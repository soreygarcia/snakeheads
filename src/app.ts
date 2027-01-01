import { askX, postProblemText, problemText, type Answer, type Question } from './api';
import { decryptCredentials, decryptFile, FileError, fileName, parse, serialize, type Credentials } from './data/file';
import type { Box } from './data/crypto';
import { costOf, Gate, profilesIn, type Bill, type Endpoint, type Refusal } from './data/gate';
import { askedAt, cleanSettings, pageOf, type Post, type Profile, type Project, type Settings, type Side, type Spend, type SpendKind, type Topic, type WordKind, type XList } from './data/model';
import { broughtOf, emptyProject, findByUsername, mergeSide, restart, mergeLookup, noteFollows, removeNoted, mergeReposts, parseUsername, projectFrom, removeProfile, replaceCategories } from './data/project';
import { DEFAULT_VISIBILITY, selectVisible } from './graph/depth';
import { GraphIndex, nodeName, postNodeId } from './graph/graph';
import { computeLayout, type Layout, type Point } from './graph/layout';
import { overviewLayout } from './graph/overview';
import { GraphRenderer, leanText } from './graph/renderer';
import { getLang, setLang, t } from './i18n';
import { detailsFor, swatch } from './ui/details';
import { aboutDialog, exampleDialog, addProfileDialog, noteDialog, findDialog, confirmDialog, keysDialog, keysGuide, limitsDialog, newProjectDialog, notice, passwordDialog, peopleNotice, projectDialog, saveDialog, type SaveChoice } from './ui/dialogs';
import { drawPictures, exampleProject } from './example/project';
import { EXAMPLE_NAME, exampleAnswer, NEW_PROFILE, POSTS, postLink } from './example/world';
import { h, isTyping, setPortal } from './ui/dom';
import { installDropzone } from './ui/dropzone';
import { adviceFor, allAdvice, markSeen, suggestedIds } from './data/advice';
import { leanOf, noFilters, startingPoints, type Lean } from './data/patterns';
import { PatternsView, patternsState } from './ui/patterns';
import { formatDateTime, formatRelative, formatTime, formatUsd } from './ui/format';
import { icon, logo, type IconName } from './ui/icons';
import { Minimap } from './ui/minimap';
import { notableIds } from './data/notable';
import { quietDialog, type QuietState } from './ui/quiet';
import { NavBar, type History } from './ui/nav';
import { postPanel, postsDialog } from './ui/posts';
import { SearchPalette } from './ui/search';
import { createThemeToggle, savedTheme } from './ui/theme';
import { spendingDialog } from './ui/spending';
import { extraChecks, extrasDialog, namesIn, SCREEN, extraName, stepsDialog, topicTitle, type ExtrasFor, type Choice, type Step } from './ui/extras';
import { aboutId, billOf, edgesOf, howManyOf, mergeGroup, mergeLists, mergeRhythm, mergeTimes, mergeTopicCount, mergeTopicPeople, mergeTweets, type About } from './data/extras';
import { priceNote } from './ui/prices';
import { tipsDialog } from './ui/tips';
import { toast } from './ui/toast';

const UNDO_LIMIT = 50;
const HISTORY_LIMIT = 200;
const NO_CATEGORY = '';
type SavePicker = (options: { suggestedName: string; types: { description: string; accept: Record<string, string[]> }[] }) => Promise<FileSystemFileHandle>;

interface Snapshot {
  project: Project;
  rev: number;
}

/** Holds the project and the session, and keeps the map, panels and toolbar in step. */
export class App {
  private project: Project | null = null;
  private graph = new GraphIndex(emptyProject());
  private history: History = { entries: [], index: -1 };
  private layout: Layout | null = null;
  private overview: Map<string, Point> | undefined;
  private hidden = new Set<string>();

  // The session: only ever in memory.
  private keys: Credentials | null = null;
  private token: string | null = null;
  private readonly realGate = new Gate();
  /** The example has a pretend count of its own. */
  private exampleGate = new Gate();
  private get gate(): Gate {
    return this.project?.example ? this.exampleGate : this.realGate;
  }
  /** What goes with each request. The example needs none, and never gets the real one. */
  private get bearer(): string | null {
    return this.project?.example ? 'example' : this.token;
  }
  private set bearer(value: string | null) {
    this.token = value;
  }
  private get longestName(): number {
    return this.project?.example ? EXAMPLE_NAME : 15;
  }
  private exampleNote(): string | null {
    return this.project?.example ? t('This is the example: nothing is asked to X and nothing is charged.', 'Es el ejemplo: no se consulta a X ni se cobra nada.') : null;
  }
  private pauseTimer = 0;

  // The project has unsaved changes when `rev` isn't the one last saved or opened.
  private rev = 0;
  private revSeq = 0;
  private savedRev = 0;
  private undoStack: Snapshot[] = [];
  private redoStack: Snapshot[] = [];
  private editingNotes = false;

  // View choices, for this session.
  private rings: 1 | 2 | 3 = 3;
  private photos = true;
  private showOverview = true;
  private legendFolded = false;
  /** Off: only those that stand out are on the map. */
  private showAll = false;
  private notable = new Set<string>();
  private allButton!: HTMLButtonElement;
  private quietButton!: HTMLButtonElement;
  /** The profile whose posts were asked to be on the map. Moving on takes them off. */
  private postsOf: string | null = null;
  private quietState: QuietState = { search: '', scroll: 0 };
  private view: 'map' | 'patterns' = 'map';
  private patternsState = patternsState();
  private showPatterns = (): void => {};
  private showMap = (): void => {};
  private starredButton!: HTMLButtonElement;
  private sidesEl!: HTMLElement;
  /** Which connections of the one in the middle are on the map. */
  private side: Side | 'all' = 'all';
  /** Suggestions ripple on the map until highlighted, unless turned off. */
  private showSuggested = true;
  private suggested = new Set<string>();

  // The page, made again when the language changes.
  private abort = new AbortController();
  private renderer!: GraphRenderer;
  private minimap!: Minimap;
  private patterns!: PatternsView;
  private nav!: NavBar;
  private search!: SearchPalette;
  private titleButton!: HTMLButtonElement;
  private dirtyEl!: HTMLElement;
  private sessionEl!: HTMLButtonElement;
  /** Spent looking for the profile of a new project, until there is one to keep it in. */
  private unfiled: Spend[] = [];
  private undoButton!: HTMLButtonElement;
  private redoButton!: HTMLButtonElement;
  private legendEl!: HTMLElement;
  private statusEl!: HTMLElement;
  private detailsEl!: HTMLElement;
  private fileInput!: HTMLInputElement;

  constructor(private readonly root: HTMLElement) {
    window.addEventListener('beforeunload', (e) => {
      if (this.isDirty || this.gate.busy) e.preventDefault();
    });
    window.addEventListener('keydown', (e) => this.onKey(e));
    this.build();
  }

  private get isDirty(): boolean {
    return !!this.project && this.rev !== this.savedRev;
  }
  private get focusId(): string | undefined {
    return this.history.entries[this.history.index];
  }

  // ------------------------------------------------------------------ The page

  private build(): void {
    this.abort.abort();
    this.abort = new AbortController();
    this.renderer?.destroy();
    this.patterns?.destroy();
    this.root.replaceChildren();
    document.documentElement.lang = getLang();
    setPortal(this.root);

    const button = (name: IconName, label: string, onclick: () => void, extra = '') => h('button', { class: `icon-btn ${extra}`, type: 'button', 'aria-label': label, title: label, onclick }, icon(name));
    const text = (name: IconName, label: string, onclick: () => void, extra = '') => h('button', { class: `btn ghost ${extra}`, type: 'button', title: label, 'aria-label': label, onclick }, icon(name), h('span', { class: 'btn-label' }, label));

    this.fileInput = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
    this.fileInput.addEventListener('change', () => {
      const file = this.fileInput.files?.[0];
      this.fileInput.value = '';
      if (file) void this.openFile(file);
    });
    this.titleButton = h('button', { class: 'map-title', type: 'button', title: t('Title and categories', 'Título y categorías'), onclick: () => this.editProject() });
    this.dirtyEl = h('button', { class: 'dirty', type: 'button', hidden: true, title: t('Unsaved changes: save (Ctrl+S)', 'Cambios sin guardar: guardar (Ctrl+S)'), 'aria-label': t('Unsaved changes: save', 'Cambios sin guardar: guardar'), onclick: () => this.save() }, icon('save', 16), h('span', { class: 'dirty-text' }, t('Unsaved changes', 'Cambios sin guardar')));
    this.sessionEl = h('button', { class: 'session-pill map-only', type: 'button', onclick: () => this.editLimits() });
    this.undoButton = button('undo', t('Undo (Ctrl+Z)', 'Deshacer (Ctrl+Z)'), () => this.undo(), 'map-only');
    this.redoButton = button('redo', t('Redo (Ctrl+Shift+Z)', 'Rehacer (Ctrl+Shift+Z)'), () => this.redo(), 'map-only');
    const other = getLang() === 'es' ? 'en' : 'es';
    const topbar = h(
      'header',
      { class: 'topbar' },
      h('button', { class: 'brand', type: 'button', title: t('Close the project', 'Cerrar el proyecto'), onclick: () => void this.closeProject() }, logo(24), h('span', { class: 'brand-name' }, 'SnakeHeads')),
      h('span', { class: 'topbar-sep', 'aria-hidden': 'true' }),
      h('div', { class: 'title-group map-only' }, this.titleButton, this.dirtyEl),
      h('div', { class: 'topbar-spacer' }),
      this.sessionEl,
      button('history', t('Spending history', 'Historial de gasto'), () => this.project && spendingDialog(this.project), 'map-only'),
      h('div', { class: 'topbar-search map-only' }, h('button', { class: 'search-trigger', type: 'button', 'aria-label': t('Search profiles', 'Buscar perfiles'), onclick: () => this.search.open() }, icon('search', 16), h('span', { class: 'search-trigger-text' }, t('Search…', 'Buscar…')), h('kbd', {}, '/'))),
      h(
        'div',
        { class: 'topbar-actions' },
        this.undoButton,
        this.redoButton,
        h('span', { class: 'topbar-divider map-only', 'aria-hidden': 'true' }),
        button('newMap', t('New project', 'Proyecto nuevo'), () => void this.newProject()),
        text('open', t('Open', 'Abrir'), () => void this.chooseFile()),
        text('save', t('Save', 'Guardar'), () => this.save(), 'map-only'),
        h('span', { class: 'topbar-divider', 'aria-hidden': 'true' }),
        h('button', { class: 'icon-btn lang-btn', type: 'button', lang: other, title: other === 'es' ? 'Cambiar a español' : 'Switch to English', 'aria-label': other === 'es' ? 'Cambiar a español' : 'Switch to English', onclick: () => {
          setLang(other);
          this.build();
          this.root.querySelector<HTMLElement>('.lang-btn')?.focus();
        } }, other.toUpperCase()),
        createThemeToggle(document.documentElement, savedTheme()).el,
        button('bulb', t('Tips: who to ask about and how to spend less', 'Consejos: a quién consultar y cómo gastar menos'), () => this.tips()),
        button('info', t('About', 'Acerca de'), () => aboutDialog()),
      ),
    );

    const stage = h('section', { class: 'stage', 'aria-label': t('Profile map', 'Mapa de perfiles') });
    this.detailsEl = h('aside', { class: 'details', 'aria-label': t('Profile details', 'Detalles del perfil') });
    const welcome = h(
      'section',
      { class: 'welcome', 'aria-label': t('Welcome', 'Bienvenida') },
      h(
        'div',
        { class: 'welcome-card' },
        logo(56),
        h('h1', {}, 'SnakeHeads'),
        h('p', { class: 'welcome-lead' }, t('Look at who follows whom on X, by hand, one click at a time.', 'Mira quién sigue a quién en X, a mano, un clic a la vez.')),
        h('div', { class: 'welcome-actions' }, h('button', { class: 'btn primary large', type: 'button', onclick: () => void this.newProject() }, icon('newMap'), t('New project', 'Proyecto nuevo')), h('button', { class: 'btn large', type: 'button', onclick: () => void this.chooseFile() }, icon('open'), t('Open file', 'Abrir archivo'))),
        h('button', { class: 'link-btn example-btn', type: 'button', onclick: () => void this.openExample() }, t('See a silly example, with no keys and no cost', 'Ver un ejemplo absurdo, sin claves y sin costo')),
        h('button', { class: 'link-btn tips-btn', type: 'button', onclick: () => this.tips() }, t('Tips: who to ask about and how to spend less', 'Consejos: a quién consultar y cómo gastar menos')),
        h('p', { class: 'welcome-note' }, t('You need the keys of your own X app. Nothing is stored here: you choose where to save.', 'Necesitas las claves de tu propia app de X. Aquí no se guarda nada: tú eliges dónde guardar.')),
        notice('info', t(
          'Each person uses their own X keys and answers for how they use this tool. X’s rules restrict investigating its users and identifying bots without its written permission: breaking them can get your account suspended.',
          'Cada persona usa sus propias claves de X y responde por el uso que le dé a esta herramienta. Las reglas de X restringen investigar a sus usuarios e identificar bots sin su permiso escrito: incumplirlas puede causar la suspensión de tu cuenta.',
        ), 'warn'),
        peopleNotice(),
      ),
      h('section', { class: 'welcome-guide' }, h('h2', {}, t('How to get your X keys', 'Cómo conseguir tus claves de X')), keysGuide()),
    );
    this.root.append(topbar, h('main', { class: 'workspace' }, stage, this.detailsEl, welcome), this.fileInput);

    // Kept when the page is built again in the other language.
    const leans = this.renderer?.leans ?? true;
    this.renderer = new GraphRenderer(stage, { onSelect: (id) => id !== this.focusId && this.focus(id) });
    this.nav = new NavBar({ onBack: () => this.go(this.history.index - 1), onForward: () => this.go(this.history.index + 1), onJump: (i) => this.go(i) });
    this.minimap = new Minimap((id) => this.focus(id));
    this.legendEl = h('div', { class: 'legend floating', role: 'region', 'aria-label': t('Colors', 'Colores'), hidden: true });
    this.statusEl = h('p', { class: 'stage-status', 'aria-live': 'polite' });
    const toggle = (name: IconName, label: string, on: () => boolean, change: () => void) => {
      const el = button(name, label, () => {
        change();
        el.setAttribute('aria-pressed', String(on()));
      }, 'view-toggle');
      el.setAttribute('aria-pressed', String(on()));
      return el;
    };
    const rings = button('rings', '', () => {
      this.rings = this.rings === 1 ? 3 : ((this.rings - 1) as 1 | 2);
      labelRings();
      this.draw(true);
    }, 'view-toggle rings-btn');
    const labelRings = () => {
      const label = t(`Rings around the middle: ${this.rings}`, `Anillos alrededor del centro: ${this.rings}`);
      rings.title = label;
      rings.setAttribute('aria-label', label);
      rings.replaceChildren(icon('rings'), h('span', { class: 'rings-count', 'aria-hidden': 'true' }, this.rings));
    };
    labelRings();
    this.allButton = h('button', { class: 'all-btn', type: 'button', onclick: () => {
      this.showAll = !this.showAll;
      this.draw(true);
    } });
    this.quietButton = h('button', { class: 'all-btn quiet-btn', type: 'button', onclick: () => {
      const project = this.project;
      if (project) quietDialog(project.profiles.filter((p) => !this.notable.has(p.id)), this.photos, this.quietState, (id) => this.focus(id));
    } }, t('List of hidden ones', 'Ver lista de ocultos'));
    this.patterns = new PatternsView(this.patternsState, {
      onSelect: (id) => this.focus(id),
      onStar: (id) => this.star(id),
      onSeen: (id) => this.commit((project) => markSeen(project, id, true)),
      onMention: (name) => this.goOrAdd(name),
      onWords: (words) => this.askMore({ words, only: ['count', 'people'] }),
      onList: (list) => void this.askGroup('members', aboutId('list', list.id, list.name)),
      onTopic: (topic) => this.moreOfTopic(topic),
      onDropTopic: (id) => {
        this.commit((project) => void (project.topics = project.topics.filter((x) => x.id !== id)));
        toast(t('Topic removed. Its people stay in the project.', 'Tema quitado. Sus personas siguen en el proyecto.'), { label: t('Undo', 'Deshacer'), onClick: () => this.undo() });
      },
      onPost: (id) => this.askMore({ post: this.project?.posts.find((x) => x.id === id) }),
      onAssign: (ids, category, on) => {
        if (category === 'new') return this.editProject(ids);
        this.commit((project) => {
          for (const p of project.profiles) {
            if (!ids.includes(p.id)) continue;
            p.categories = category === null ? [] : p.categories.filter((c) => c !== category);
            if (category && on) p.categories.push(category);
          }
        });
      },
    });
    const views = (['map', 'patterns'] as const).map((view) =>
      h('button', { type: 'button', onclick: () => {
        this.view = view;
        showView();
      } }, view === 'map' ? t('Map', 'Mapa') : t('Patterns', 'Patrones')),
    );
    const showView = () => {
      views.forEach((el, i) => el.setAttribute('aria-pressed', String((i === 1) === (this.view === 'patterns'))));
      stage.classList.toggle('in-patterns', this.view === 'patterns');
      this.patterns.show(this.view === 'patterns');
    };
    showView();
    this.showMap = () => {
      if (this.view === 'map') return;
      const inside = this.patterns.el.contains(document.activeElement);
      this.view = 'map';
      showView();
      // From the keyboard, the way back is right there.
      if (inside) views[1].focus();
    };
    this.showPatterns = () => {
      this.view = 'patterns';
      showView();
      this.draw(false);
    };
    stage.append(
      h(
        'div',
        { class: 'view-tabs map-only' },
        h('div', { class: 'segmented', role: 'group', 'aria-label': t('What to see', 'Qué ver') }, ...views),
        h('button', { class: 'btn small add-btn', type: 'button', title: t('Add a profile by hand; the main one doesn’t change', 'Agregar un perfil a mano; el principal no cambia'), onclick: () => this.addProfile() }, icon('plus', 15), t('Profile…', 'Perfil…')),
        h('button', { class: 'btn small posts-btn', type: 'button', title: t('See who reposted a post', 'Ver quiénes repostearon un tuit'), onclick: () => this.openPosts() }, icon('repost', 15), t('Reposts…', 'Reposts…')),
        (this.starredButton = h('button', { class: 'btn small starred-btn', type: 'button', onclick: () => this.openStarred() })),
        (this.sidesEl = h('div', { class: 'sides' })),
      ),
      this.patterns.el,
      this.minimap.el,
      this.statusEl,
      this.legendEl,
      this.nav.el,
      h(
        'div',
        { class: 'zoom-controls floating', role: 'group', 'aria-label': t('View', 'Vista') },
        h('div', { class: 'all-group' }, this.allButton, this.quietButton),
        h(
          'div',
          { class: 'zoom-row' },
          toggle('image', t('Profile pictures (from X’s picture servers)', 'Fotos de perfil (de los servidores de imágenes de X)'), () => this.photos, () => {
            this.photos = !this.photos;
            this.renderer.setPhotos(this.photos);
            this.drawDetails();
          }),
          toggle('overview', t('Overview of the whole map', 'Vista de todo el mapa'), () => this.showOverview, () => {
            this.showOverview = !this.showOverview;
            this.draw(false);
          }),
          rings,
          button('plus', t('Zoom in', 'Acercar'), () => this.renderer.zoomBy(1.3)),
          button('minus', t('Zoom out', 'Alejar'), () => this.renderer.zoomBy(1 / 1.3)),
          button('recenter', t('Re-center (C)', 'Centrar (C)'), () => this.renderer.recenter()),
        ),
      ),
    );
    this.search = new SearchPalette(
      {
        profiles: () => this.project?.profiles ?? [],
        recent: () => [...new Set(this.history.entries.slice(0, this.history.index + 1).reverse())].flatMap((id) => this.project?.profiles.find((p) => p.id === id) ?? []),
        categoriesOf: (p) => this.project?.categories.filter((c) => p.categories.includes(c.id)) ?? [],
      },
      (id) => this.focus(id),
      this.root,
    );
    // Nobody in the example has a page on X.
    this.root.addEventListener('click', (e) => {
      if (!this.project?.example || !(e.target as Element).closest?.('a[href^="https://x.com/"]')) return;
      e.preventDefault();
      toast(t('The example is invented, so it doesn’t open X. With real profiles, this opens x.com.', 'El ejemplo es inventado, así que no abre X. Con perfiles reales, esto abre x.com.'));
    }, { signal: this.abort.signal });
    installDropzone(this.root, (file) => void this.openFile(file), this.abort.signal);
    this.layout = null;
    this.renderer.setPhotos(this.photos);
    this.renderer.leans = leans;
    this.draw(false);
  }

  private onKey(e: KeyboardEvent): void {
    if (document.querySelector('dialog[open]')) return;
    const ctrl = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (ctrl && key === 's') {
      e.preventDefault();
      if (this.project) this.save();
      return;
    }
    if (!this.project) return;
    if (ctrl && key === 'k') this.search.open();
    else if (isTyping(e)) return;
    else if (ctrl && key === 'z') (e.shiftKey ? () => this.redo() : () => this.undo())();
    else if (e.altKey && e.key === 'ArrowLeft') this.go(this.history.index - 1);
    else if (e.altKey && e.key === 'ArrowRight') this.go(this.history.index + 1);
    else if (ctrl || e.altKey) return;
    else if (e.key === '/') this.search.open();
    else if (key === 'c') this.renderer.recenter();
    else return;
    e.preventDefault();
  }

  // ------------------------------------------------------------------ Drawing

  /** Every dot there is: profiles and posts. */
  private known(project: Project): Set<string> {
    return new Set([...project.profiles.map((p) => p.id), ...project.posts.map((x) => postNodeId(x.id))]);
  }
  /** The post in the middle, if that's what is there. */
  private get focusPost(): Post | undefined {
    return this.project?.posts.find((x) => postNodeId(x.id) === this.focusId);
  }

  /** Put one in the middle of the map, coming from wherever: a loose one has no other way in. */
  private focus(id: string): void {
    if (!this.project || !this.known(this.project).has(id)) return;
    this.showMap();
    if (id !== this.focusId) {
      const entries = [...this.history.entries.slice(0, this.history.index + 1), id].slice(-HISTORY_LIMIT);
      this.history = { entries, index: entries.length - 1 };
    }
    this.draw(true);
  }

  private go(index: number): void {
    if (index < 0 || index >= this.history.entries.length) return;
    this.history.index = index;
    this.draw(true);
  }

  /** Redraw everything from the project. */
  private draw(animate: boolean): void {
    const project = this.project;
    document.body.classList.toggle('has-map', !!project);
    this.updateBar();
    if (!project) {
      this.renderer.setGraph(null);
      this.detailsEl.replaceChildren();
      this.legendEl.hidden = this.minimap.el.hidden = true;
      return;
    }
    // Steps to profiles that were removed are left out of the history.
    const known = this.known(project);
    const before = this.history.entries.slice(0, this.history.index + 1).filter((id) => known.has(id));
    const after = this.history.entries.slice(this.history.index + 1).filter((id) => known.has(id));
    this.history = { entries: [...before, ...after], index: before.length - 1 };
    if (this.history.index < 0) {
      const start = project.head ?? project.profiles[0]?.id;
      if (!start) return void this.setProject(null, null);
      this.history = { entries: [start], index: 0 };
    }

    const focus = this.focusId!;
    // With several categories, one that is on is enough.
    const shown = (p: Profile) => (p.categories.length ? p.categories : [NO_CATEGORY]).some((key) => !this.hidden.has(key));
    // The profile in the middle always shows, whatever the filter.
    const whole = new GraphIndex(project);
    const advice = allAdvice(project);
    this.suggested = suggestedIds(project, advice);
    // Posts live in a view of their own: one at a time, with its people and nobody else.
    const people = new GraphIndex(project, undefined, () => false);
    this.notable = notableIds(project, advice, this.suggested, people);
    const post = this.focusPost;
    if (this.postsOf !== focus) this.postsOf = null;
    if (post) {
      const own = new Set(post.people);
      const author = post.author.toLowerCase();
      this.graph = new GraphIndex(project, (p) => shown(p) && (own.has(p.id) || (!!author && p.username.toLowerCase() === author)), (x) => x === post);
    } else {
      const asked = new Set(this.postsOf ? whole.postsOf(this.postsOf).map((n) => n.id) : []);
      const inSide = (id: string) => this.side === 'all' || (this.side === 'followers' ? people.follows(id, focus) : people.follows(focus, id));
      this.graph = new GraphIndex(project, (p) => p.id === focus || (inSide(p.id) && shown(p) && (this.showAll || this.notable.has(p.id))), (x) => asked.has(postNodeId(x.id)));
    }
    this.renderer.replaceGraph(this.graph);
    const visibility = selectVisible(this.graph.adjacency, focus, { ...DEFAULT_VISIBILITY, maxDepth: this.rings });
    while (visibility.counts.length < 4) visibility.counts.push(0);
    this.layout = computeLayout(focus, visibility.depths, this.graph.adjacency, this.layout?.positions, { labelDepth2: visibility.labelDepth2, categoryOf: (id) => this.graph.categoryOf(id)?.id ?? null });
    const trail = [...new Set(this.history.entries.slice(0, this.history.index).reverse())].filter((id) => id !== focus).slice(0, 6);
    this.renderer.suggested = this.showSuggested ? this.suggested : new Set();
    this.renderer.render({ focusId: focus, visibility, layout: this.layout, trail }, { animate });
    this.nav.update(this.history, (id) => nodeName(whole.get(id)));

    const inView = new Set(visibility.depths.keys());
    const lines = project.follows.map((f): [string, string] => [f.source, f.target]);
    this.overview = overviewLayout([...people.nodes.keys()], lines, this.overview);
    this.minimap.el.hidden = !this.showOverview || !!post || people.nodes.size < 2;
    this.minimap.setMap([...people.nodes.values()].map((p) => ({ id: p.id, name: nodeName(p), color: whole.categoryOf(p.id)?.color })), lines, this.overview);
    this.minimap.update({ focus, inView, trail });

    const near = [...people.neighbors(focus)];
    const sides = { followers: near.filter((id) => people.follows(id, focus)).length, following: near.filter((id) => people.follows(focus, id)).length };
    this.drawSides(sides, !!post);
    const seen = project.profiles.filter((p) => inView.has(p.id)).length;
    const status = t(`${seen} of ${project.profiles.length} profiles in view`, `${seen} de ${project.profiles.length} perfiles a la vista`);
    const asked = project.profiles.filter((p) => p.followersAt).length;
    const askedOut = project.profiles.filter((p) => p.followingAt).length;
    const quiet = project.profiles.length - this.notable.size;
    this.allButton.hidden = !quiet || !!post;
    this.quietButton.hidden = !quiet || this.showAll || !!post;
    this.allButton.setAttribute('aria-pressed', String(this.showAll));
    this.allButton.title = this.showAll ? t('Leave only those that stand out', 'Dejar solo los que llaman la atención') : t(`See also ${quiet} with nothing that stands out`, `Ver también ${quiet} sin nada que llame la atención`);
    this.allButton.setAttribute('aria-label', this.allButton.title);
    this.allButton.replaceChildren(icon('eye', 16), this.showAll ? t('See fewer', 'Ver menos') : t('See all', 'Ver todos'), ...(this.showAll ? [] : [h('b', {}, `+${quiet}`)]));
    this.statusEl.textContent = status + (quiet && !this.showAll ? t(' · only those that stand out', ' · solo los que llaman la atención') : '') + (asked ? t(` · followers requested for ${asked}`, ` · seguidores consultados de ${asked}`) : '') + (askedOut ? t(` · following for ${askedOut}`, ` · seguidos de ${askedOut}`) : '') + (visibility.shownDepth < this.rings ? t(' · outer ring hidden to reduce clutter', ' · anillo exterior oculto para ver mejor') : '');
    if (post) this.statusEl.textContent = t(`Only this post and the ${post.people.length} who reposted it`, `Solo este tuit y las ${post.people.length} personas que lo repostearon`);
    else if (this.side !== 'all') {
      const [all, name] = [sides[this.side], nodeName(whole.get(focus))];
      const some = seen - 1;
      this.statusEl.textContent = this.side === 'followers'
        ? all ? t(`Only followers of ${name}: ${some} of ${all} in view`, `Solo seguidores de ${name}: ${some} de ${all} a la vista`) : t(`You have no followers of ${name} yet`, `Aún no tienes seguidores de ${name}`)
        : all ? t(`Only who ${name} follows: ${some} of ${all} in view`, `Solo a quién sigue ${name}: ${some} de ${all} a la vista`) : t(`You haven’t got who ${name} follows yet`, `Aún no has traído a quién sigue ${name}`);
    }
    this.drawLegend(inView);
    const starred = project.profiles.filter((p) => p.starred).length;
    const starredName = t(`See the ${starred} highlighted `, `Ver los ${starred} destacados`);
    this.starredButton.replaceChildren(icon('star', 15), h('span', {}, t('Highlighted', 'Destacados')), h('b', {}, starred));
    this.starredButton.title = starredName;
    this.starredButton.setAttribute('aria-label', starredName);
    this.patterns.update({ profiles: project.profiles, categories: project.categories, posts: project.posts.map((x) => ({ id: x.id, name: nodeName(whole.get(postNodeId(x.id))), post: x })), topics: project.topics.map((topic) => ({ topic, name: topicTitle(topic, namesIn(project)) })), follows: project.follows, groups: startingPoints(project), advice, suggested: this.suggested, graph: whole, head: project.head, focus, photos: this.photos, links: (id) => whole.degree(id) });
    this.drawDetails();
  }

  private drawDetails(): void {
    if (this.focusPost) return this.drawPost(this.focusPost);
    const p = this.project?.profiles.find((x) => x.id === this.focusId);
    if (!p) return;
    const top = this.detailsEl.scrollTop;
    const same = this.detailsEl.dataset.id === p.id;
    // Redrawing must not take the cursor out of the notes.
    const active = document.activeElement;
    const typing = same && active instanceof HTMLTextAreaElement && this.detailsEl.contains(active) ? ([active.selectionStart, active.selectionEnd] as const) : null;
    // Connections in the panel ignore the category filter: it only changes the map.
    this.detailsEl.replaceChildren(
      detailsFor(p, new GraphIndex(this.project!), {
        photos: this.photos,
        head: this.project!.head,
        categories: this.project!.categories,
        settings: this.project!.settings,
        ask: (q, side) => {
          const max = this.howMany(q, side);
          const refusal = this.gate.check(side, max, this.project!.settings);
          return { max, usd: max * this.project!.settings.pricePerProfile, refusal };
        },
        onSelect: (id) => this.focus(id),
        postsShown: this.postsOf === p.id,
        onPosts: (on) => {
          this.postsOf = on ? p.id : null;
          this.draw(true);
          this.detailsEl.querySelector<HTMLElement>('.posts-toggle')?.focus({ preventScroll: true });
        },
        longest: this.longestName,
        find: (username) => findByUsername(this.project!, username),
        onMention: (username) => this.goOrAdd(username),
        onAskMore: (id) => this.askMore({ profile: this.project?.profiles.find((x) => x.id === id) }),
        onChart: (id, chart) => {
          this.patternsState.filters = noFilters();
          this.patternsState.chosen = new Set([id]);
          this.patternsState.chart = chart;
          this.showPatterns();
        },
        onPeople: (id, side) => void this.getPeople(id, side),
        onRefresh: (id) => void this.refreshProfile(id),
        onNotes: (id, value) => {
          if (!this.editingNotes) this.remember();
          this.editingNotes = true;
          const q = this.project?.profiles.find((x) => x.id === id);
          if (q) q.notes = value;
          this.updateBar();
        },
        onNotesDone: () => void (this.editingNotes = false),
        onCategory: (id, category) => {
          if (category === 'new') return this.editProject([id]);
          this.commit((project) => {
            const q = project.profiles.find((x) => x.id === id)!;
            if (category === null) q.categories = [];
            else q.categories = q.categories.includes(category) ? q.categories.filter((c) => c !== category) : [...q.categories, category];
          });
        },
        advice: adviceFor(p, this.project!),
        onSeen: (id, on) => {
          this.commit((project) => markSeen(project, id, on));
          this.detailsEl.querySelector<HTMLElement>('.seen-btn')?.focus();
        },
        onStar: (id) => this.star(id),
        onDelete: (id) => void this.deleteProfile(id),
        onNote: (id) => this.noteConnection(id),
        onUnnote: (source, target) => {
          this.commit((project) => removeNoted(project, source, target));
          this.detailsEl.querySelector<HTMLElement>('.note-link')?.focus();
        },
      }),
    );
    this.detailsEl.dataset.id = p.id;
    if (typing) {
      const notes = this.detailsEl.querySelector('textarea');
      notes?.focus({ preventScroll: true });
      notes?.setSelectionRange(...typing);
    }
    this.detailsEl.scrollTop = same ? top : 0;
  }

  private drawPost(post: Post): void {
    const project = this.project!;
    const id = postNodeId(post.id);
    const same = this.detailsEl.dataset.id === id;
    const top = this.detailsEl.scrollTop;
    // A name being typed is kept when the panel is drawn again.
    const typing = same ? this.detailsEl.querySelector<HTMLInputElement>('input:focus') : null;
    const graph = new GraphIndex(project);
    this.detailsEl.replaceChildren(
      postPanel(graph.get(id)!, graph, {
        head: project.head,
        settings: project.settings,
        ask: () => {
          const max = project.settings.perClick;
          return { max, usd: max * project.settings.pricePerProfile, refusal: this.gate.check('reposts', max, project.settings) };
        },
        onSelect: (to) => this.focus(to),
        onBack: () => {
          const known = new Set(project.profiles.map((x) => x.id));
          const last = this.history.entries.slice(0, this.history.index).reverse().find((x) => known.has(x));
          const to = last ?? project.head ?? post.people.find((x) => known.has(x));
          if (to) this.focus(to);
        },
        onMore: (x) => void this.getReposts(x),
        onAskMore: (x) => this.askMore({ post: x }),
        onName: (postId, name) => {
          if (this.project?.posts.find((x) => x.id === postId)?.name === name) return;
          this.commit((q) => {
            const x = q.posts.find((y) => y.id === postId);
            if (x) x.name = name;
          });
        },
        onPatterns: (postId) => {
          this.patternsState.filters = { ...noFilters(), post: postId };
          this.showPatterns();
        },
        onDelete: (postId) => {
          this.commit((q) => void (q.posts = q.posts.filter((x) => x.id !== postId)));
          toast(t('Post removed. The people stay in the project: you find them in search and in Patterns.', 'Tuit quitado. Las personas siguen en el proyecto: las encuentras en el buscador y en Patrones.'), { label: t('Undo', 'Deshacer'), onClick: () => this.undo() }, 9000);
        },
      }),
    );
    this.detailsEl.dataset.id = id;
    if (typing) {
      const name = this.detailsEl.querySelector('input');
      if (name) name.value = typing.value;
      name?.focus({ preventScroll: true });
    }
    this.detailsEl.scrollTop = same ? top : 0;
  }

  /** Which of the two lists of the one in the middle to see. It only hides: nothing is asked. */
  private drawSides(count: Record<Side, number>, hidden: boolean): void {
    this.sidesEl.hidden = hidden;
    const option = (side: Side | 'all', name: string, title: string) =>
      h('button', { type: 'button', title, 'aria-pressed': String(this.side === side), 'data-side': side, onclick: () => {
        this.side = side;
        this.draw(true);
        this.sidesEl.querySelector<HTMLElement>(`[data-side="${side}"]`)?.focus();
      } }, side === 'all' ? null : swatch(`var(--side-${side})`), name, side === 'all' ? null : h('b', {}, count[side]));
    this.sidesEl.replaceChildren(
      h(
        'div',
        { class: 'segmented', role: 'group', 'aria-label': t('Whose connections to see', 'Qué conexiones ver') },
        option('all', t('Everyone', 'Todos'), t('Followers and followed', 'Seguidores y seguidos')),
        option('followers', t('Followers', 'Seguidores'), t('Only those who follow the one in the middle', 'Solo quienes siguen al del centro')),
        option('following', t('Following', 'Seguidos'), t('Only those the one in the middle follows', 'Solo a quienes sigue el del centro')),
      ),
    );
  }

  private drawLegend(inView: Set<string>): void {
    const { categories, profiles } = this.project!;
    const leaning = profiles.map((p) => ({ id: p.id, lean: leanOf(p) })).filter((x) => x.lean);
    this.legendEl.hidden = !categories.length && !leaning.length && !this.suggested.size;
    if (this.legendEl.hidden) return;
    const leanRow = (lean: Lean, name: string) => {
      const all = leaning.filter((x) => x.lean === lean);
      return all.length ? h('li', { title: leanText(lean) }, swatch(`var(--lean-${lean})`), h('span', { class: 'legend-name' }, name), h('span', { class: 'legend-count' }, h('b', {}, all.filter((x) => inView.has(x.id)).length), h('span', { class: 'legend-of' }, `/${all.length}`))) : null;
    };
    const leanCheck = h('input', { class: 'lean-check', type: 'checkbox' });
    leanCheck.checked = this.renderer.leans;
    leanCheck.addEventListener('change', () => {
      this.renderer.leans = leanCheck.checked;
      this.draw(false);
      this.legendEl.querySelector<HTMLElement>('.lean-check')?.focus();
    });
    const suggestCheck = h('input', { class: 'lean-check suggest-check', type: 'checkbox' });
    suggestCheck.checked = this.showSuggested;
    suggestCheck.addEventListener('change', () => {
      this.showSuggested = suggestCheck.checked;
      this.draw(false);
      this.legendEl.querySelector<HTMLElement>('.suggest-check')?.focus();
    });
    const row = (key: string, name: string, color: string) => {
      const all = profiles.filter((p) => (key ? p.categories.includes(key) : !p.categories.length));
      if (!key && !all.length) return null;
      const seen = all.filter((p) => inView.has(p.id)).length;
      const on = !this.hidden.has(key);
      const check = h('input', { class: 'legend-check', type: 'checkbox', 'aria-label': t(`Show ${name}`, `Mostrar ${name}`) });
      check.checked = on;
      check.style.setProperty('--swatch', color);
      check.addEventListener('change', () => {
        if (check.checked) this.hidden.delete(key);
        else this.hidden.add(key);
        this.draw(true);
      });
      return h('li', { class: on ? '' : 'off' }, h('label', { class: 'legend-row' }, check, h('span', { class: `legend-name${key ? '' : ' muted'}` }, name)), h('span', { class: 'legend-count', title: t(`${seen} in view, ${all.length} in all`, `${seen} a la vista, ${all.length} en total`) }, h('b', {}, seen), h('span', { class: 'legend-of' }, `/${all.length}`)));
    };
    this.legendEl.classList.toggle('folded', this.legendFolded);
    this.legendEl.replaceChildren(
      h(
        'div',
        { class: 'legend-head' },
        h('button', { class: 'legend-fold', type: 'button', 'aria-expanded': String(!this.legendFolded), onclick: () => {
          this.legendFolded = !this.legendFolded;
          this.drawLegend(inView);
        } }, icon(this.legendFolded ? 'forward' : 'expandMore', 14), t('Colors', 'Colores')),
        h('button', { class: 'icon-btn small', type: 'button', 'aria-label': t('Edit categories', 'Editar categorías'), title: t('Edit categories', 'Editar categorías'), onclick: () => this.editProject() }, icon('edit', 14)),
      ),
      h('ul', { hidden: this.legendFolded }, ...categories.map((c) => row(c.id, c.name, c.color)), categories.length ? row(NO_CATEGORY, t('No category', 'Sin categoría'), 'var(--node-1)') : null),
      ...(leaning.length
        ? [h(
            'div',
            { class: 'legend-leans', hidden: this.legendFolded },
            h('label', { class: 'legend-row' }, leanCheck, t('Following and followers', 'Seguidos y seguidores')),
            leanCheck.checked ? h('ul', {}, leanRow('followed', t('Followed by many more', 'La siguen muchos más')), leanRow('follows', t('Follows many more', 'Sigue a muchos más'))) : null,
          )]
        : []),
      ...(this.suggested.size
        ? [h(
            'div',
            { class: 'legend-leans', hidden: this.legendFolded, title: t('Open one to see why. It stops when you highlight it or press “Already seen”.', 'Abre uno para ver por qué. Deja de brillar cuando lo destacas o pulsas “Ya lo vi”.') },
            h('label', { class: 'legend-row' }, suggestCheck, swatch('var(--suggest)'), h('span', { class: 'legend-name' }, t('Suggested', 'Sugeridos')), h('span', { class: 'legend-count' }, h('b', {}, [...this.suggested].filter((id) => inView.has(id)).length), h('span', { class: 'legend-of' }, `/${this.suggested.size}`))),
          )]
        : []),
    );
  }

  private updateBar(): void {
    const project = this.project;
    document.title = project ? `${project.title || t('Untitled', 'Sin título')}${this.isDirty ? ' •' : ''} · SnakeHeads` : 'SnakeHeads';
    if (!project) return;
    this.titleButton.textContent = project.title || t('Untitled', 'Sin título');
    this.dirtyEl.hidden = !this.isDirty;
    this.undoButton.disabled = !this.undoStack.length;
    this.redoButton.disabled = !this.redoStack.length;
    const { profiles, spentUsd } = this.gate;
    const label = project.example ? t('Invented example: pretend spending. Limits', 'Ejemplo inventado: gasto de mentira. Límites') : t('Limits and connection', 'Límites y conexión');
    this.sessionEl.title = label;
    this.sessionEl.replaceChildren(
      swatch(project.example ? '#7048e8' : this.bearer ? '#2f9e44' : '#868e96'),
      h('span', {}, project.example ? h('b', {}, t('Example', 'Ejemplo'), ' · ') : null, profiles === 1 ? t('1 profile', '1 perfil') : t(`${profiles} profiles`, `${profiles} perfiles`), ' · ', h('b', {}, `~${formatUsd(spentUsd)}`), h('span', { class: 'session-cap' }, t(` of ${formatUsd(project.settings.capUsd)}`, ` de ${formatUsd(project.settings.capUsd)}`))),
    );
    this.sessionEl.setAttribute('aria-label', `${label}. ${this.sessionUsed()}`);
  }

  private sessionUsed(): string {
    const { requests, profiles, spentUsd } = this.gate;
    return t(`This session: ${requests} requests, ${profiles} profiles, about ${formatUsd(spentUsd)}`, `Esta sesión: ${requests} consultas, ${profiles} perfiles, cerca de ${formatUsd(spentUsd)}`);
  }

  // ------------------------------------------------------------------ Changes

  /** Keep the project as it is now for Undo, and count a change. */
  private remember(): void {
    this.undoStack.push({ project: structuredClone(this.project!), rev: this.rev });
    if (this.undoStack.length > UNDO_LIMIT) this.undoStack.shift();
    this.redoStack = [];
    this.rev = ++this.revSeq;
  }

  private commit(change: (project: Project) => void): void {
    if (!this.project) return;
    this.editingNotes = false;
    this.remember();
    change(this.project);
    this.draw(true);
  }

  /**
   * Add what X returned. It was paid for, so Undo and Redo never take it away:
   * it goes in the project and in every earlier state kept for them.
   */
  private keep(add: (project: Project) => void): void {
    if (!this.project) return;
    this.editingNotes = false;
    for (const snapshot of [...this.undoStack, ...this.redoStack]) {
      add(snapshot.project);
      snapshot.rev = ++this.revSeq;
    }
    add(this.project);
    this.rev = ++this.revSeq;
    this.draw(true);
  }

  private star(id: string): void {
    this.commit((project) => {
      const p = project.profiles.find((x) => x.id === id);
      if (p) p.starred = !p.starred;
    });
  }

  private undo(): void {
    this.swap(this.undoStack, this.redoStack);
  }
  private redo(): void {
    this.swap(this.redoStack, this.undoStack);
  }
  private swap(from: Snapshot[], to: Snapshot[]): void {
    const next = from.pop();
    if (!next || !this.project) return;
    to.push({ project: this.project, rev: this.rev });
    // Limits are about spending: undoing a change on the map never brings back older ones.
    next.project.settings = this.project.settings;
    // And what was paid stays paid.
    next.project.spending = this.project.spending;
    this.project = next.project;
    this.rev = next.rev;
    this.editingNotes = false;
    this.draw(true);
  }

  private setProject(project: Project | null, saved: 'saved' | 'unsaved' | null): void {
    this.project = project;
    this.history = { entries: [], index: -1 };
    this.undoStack = [];
    this.redoStack = [];
    this.hidden.clear();
    this.quietState = { search: '', scroll: 0 };
    this.side = 'all';
    this.patternsState.chosen.clear();
    this.patternsState.filters = noFilters();
    this.layout = null;
    this.overview = undefined;
    this.rev = ++this.revSeq;
    this.savedRev = saved === 'unsaved' ? -1 : this.rev;
    this.renderer.setGraph(null);
    this.draw(false);
  }

  private editProject(assignTo?: string[]): void {
    const project = this.project;
    if (!project) return;
    const old = new Set(project.categories.map((c) => c.id));
    projectDialog({
      title: project.title,
      categories: project.categories,
      usage: (id) => project.profiles.filter((p) => p.categories.includes(id)).length,
      addNew: !!assignTo,
      onSave: (title, categories) =>
        this.commit((p) => {
          p.title = title;
          replaceCategories(p, categories);
          const made = categories.find((c) => !old.has(c.id));
          if (made) for (const x of p.profiles) if (assignTo?.includes(x.id)) x.categories.push(made.id);
          for (const key of [...this.hidden]) if (key && !categories.some((c) => c.id === key)) this.hidden.delete(key);
        }),
    });
  }

  private async deleteProfile(id: string): Promise<void> {
    const p = this.project?.profiles.find((x) => x.id === id);
    if (!p) return;
    const ok = await confirmDialog({
      title: t(`Delete @${p.username}?`, `¿Eliminar @${p.username}?`),
      message: [t('Its information, your notes and its connections are removed from this project. Files you already saved don’t change: save again and delete the old ones. Getting it from X again would cost you again.', 'Se quitan de este proyecto su información, tus notas y sus conexiones. Los archivos que ya guardaste no cambian: guarda de nuevo y borra los anteriores. Traerlo otra vez de X te costaría de nuevo.')],
      confirmLabel: t('Delete', 'Eliminar'),
      danger: true,
    });
    if (ok) this.removeNow(id);
  }

  private removeNow(id: string): void {
    if (this.project?.profiles.length === 1) return this.setProject(null, null);
    this.commit((project) => removeProfile(project, id));
    toast(t('Profile deleted.', 'Perfil eliminado.'), { label: t('Undo', 'Deshacer'), onClick: () => this.undo() });
  }

  // ------------------------------------------------------------------ Asking X

  /** One request, sent only from here and only after a click. */
  private async request(endpoint: Endpoint, question: Question, most: Bill, settings = this.project?.settings ?? cleanSettings(undefined), spending = this.project?.spending, noted?: { kind: SpendKind; about: string }): Promise<Answer> {
    // The same one to the end, whatever gets opened meanwhile.
    const gate = this.gate;
    const example = this.project?.example;
    gate.begin(endpoint, most, settings);
    if (this.project) this.drawDetails();
    let answer: Answer = { ok: false, code: 'unknown' };
    try {
      if (example) {
        await new Promise((done) => window.setTimeout(done, 350));
        answer = exampleAnswer(question, example);
      } else answer = await askX(question);
    } finally {
      const returned: Bill = answer.ok ? { profiles: answer.users?.length ?? 0, posts: answer.tweets?.length ?? 0, lists: answer.lists?.length ?? 0, counts: endpoint === 'count' ? 1 : 0 } : answer.code === 'timeout' ? (typeof most === 'number' ? { profiles: most } : most) : {};
      const usd = costOf(returned, settings);
      const tooMany = !answer.ok && answer.code === 'too-many';
      gate.finish(endpoint, returned, settings, answer.limit || tooMany ? { remaining: answer.limit?.remaining ?? null, resetAt: answer.limit?.resetAt ?? null, tooMany } : undefined);
      if (endpoint !== 'connect' && usd) {
        const about = noted ? noted.about : 'id' in question ? question.id : answer.ok ? answer.users?.[0]?.id : undefined;
        spending?.push({ at: new Date().toISOString(), kind: noted?.kind ?? (endpoint as SpendKind), profiles: profilesIn(returned), ...(returned.posts ? { posts: returned.posts } : {}), ...(returned.lists ? { lists: returned.lists } : {}), usd, ...(about ? { about } : {}), ...(answer.ok ? {} : { unsure: true as const }) });
        // Not in the saved file yet, whatever Undo brings back.
        if (spending && spending === this.project?.spending) {
          for (const snapshot of [...this.undoStack, ...this.redoStack]) snapshot.rev = ++this.revSeq;
          this.rev = ++this.revSeq;
        }
      }
      // X no longer accepts this access: the next click asks to connect again.
      if (!answer.ok && answer.code === 'bad-credentials' && endpoint !== 'connect' && !example) {
        this.bearer = null;
        if (this.keys && 'bearer' in this.keys) this.keys = null;
      }
      this.updateBar();
      this.waitForPause();
    }
    return answer;
  }

  /** Show the button again when the pause (or X's wait) is over. It doesn't ask for anything. */
  private waitForPause(): void {
    window.clearTimeout(this.pauseTimer);
    if (!this.project) return;
    this.drawDetails();
    const { settings } = this.project;
    const waits = (this.focusPost ? (['reposts'] as const) : (['followers', 'following'] as const)).flatMap((side) => {
      const refusal = this.gate.check(side, 0, settings);
      return refusal && 'until' in refusal ? [refusal.until] : [];
    });
    if (waits.length) this.pauseTimer = window.setTimeout(() => this.waitForPause(), Math.min(Math.max(50, Math.min(...waits) - Date.now() + 50), 2 ** 31 - 1));
  }

  /** Whether a request the person just asked for may go out. The short pause is waited for, not turned into a problem. */
  private async ready(endpoint: Endpoint, most: Bill, settings: Settings): Promise<Refusal | null> {
    const refusal = this.gate.check(endpoint, most, settings);
    if (refusal?.why !== 'pause') return refusal;
    await new Promise((done) => window.setTimeout(done, Math.max(0, refusal.until - Date.now()) + 30));
    return this.gate.check(endpoint, most, settings);
  }

  private refusalText(refusal: Refusal): string {
    switch (refusal.why) {
      case 'busy':
        return t('Another request is still running.', 'Todavía hay otra consulta en curso.');
      case 'pause':
        return t('A short pause between requests: try again in a few seconds.', 'Una pausa corta entre consultas: inténtalo en unos segundos.');
      case 'limit':
        return t(`X asked to wait. You can go on at ${formatTime(refusal.until)}.`, `X pidió esperar. Puedes seguir a las ${formatTime(refusal.until)}.`);
      case 'cap':
        return t(`This would take the session to about ${formatUsd(refusal.wouldSpend)}, over the most you chose to spend. You can change it in “Limits and connection”.`, `Con esto la sesión llegaría a cerca de ${formatUsd(refusal.wouldSpend)}, más del tope que elegiste. Puedes cambiarlo en “Límites y conexión”.`);
    }
  }

  private failure(answer: Extract<Answer, { ok: false }>, endpoint: Endpoint): string {
    if (answer.code === 'too-many') {
      const refusal = this.gate.check(endpoint, 0, cleanSettings(undefined));
      return refusal?.why === 'limit' ? this.refusalText(refusal) : problemText(answer.code);
    }
    return endpoint === 'reposts' || endpoint === 'times' ? postProblemText(answer.code) : problemText(answer.code);
  }

  /** Connected already, or connects with the person's keys. */
  private async connect(): Promise<boolean> {
    if (this.bearer) return true;
    const attempt = async (keys: Credentials): Promise<string | null> => {
      if ('bearer' in keys) {
        // Nothing to exchange: X checks it with the first request.
        this.keys = keys;
        this.bearer = keys.bearer;
        this.updateBar();
        return null;
      }
      const refusal = await this.ready('connect', 0, cleanSettings(undefined));
      if (refusal) return this.refusalText(refusal);
      const answer = await this.request('connect', { op: 'connect', ...keys }, 0);
      if (!answer.ok) return this.failure(answer, 'connect');
      this.keys = keys;
      this.bearer = answer.bearer ?? null;
      this.updateBar();
      return null;
    };
    if (this.keys) {
      // Keys from the opened file: still one click to connect.
      const keys = this.keys;
      if ('bearer' in keys) return !(await attempt(keys));
      const ok = await confirmDialog({ title: t('Connect with X', 'Conectar con X'), message: [t('Connect with the keys in this session? It makes one request to X, which returns no profiles.', '¿Conectar con las claves de esta sesión? Hace una consulta a X, que no devuelve perfiles.')], confirmLabel: t('Connect', 'Conectar') });
      if (!ok) return false;
      const problem = await attempt(keys);
      if (!problem) return true;
      toast(problem, undefined, 9000);
      if (problem !== problemText('bad-credentials')) return false;
      this.keys = null;
    }
    return keysDialog(this.project?.settings ?? cleanSettings(undefined), attempt);
  }

  private async openExample(): Promise<void> {
    if (!(await this.mayLeave())) return;
    this.exampleGate = new Gate();
    this.view = 'map';
    this.showMap();
    this.setProject(exampleProject(getLang()), 'saved');
    exampleDialog();
  }

  private async newProject(): Promise<void> {
    if (!(await this.mayLeave())) return;
    // A real project can't start from the example, nor share anything with it.
    if (this.project?.example) this.setProject(null, null);
    if (!(await this.connect())) return;
    newProjectDialog(
      cleanSettings(this.project?.settings),
      async (username, settings) => {
        // Already in the open project: use that instead of paying for it again.
        const known = this.project && findByUsername(this.project, username);
        if (known) {
          this.setProject({ ...projectFrom(this.project!, known.id, settings), spending: this.unfiled.splice(0) }, 'unsaved');
          toast(t(`Nothing was requested: you already had @${known.username}, from ${formatDateTime(known.fetchedAt)}.`, `No se consultó nada: ya tenías a @${known.username}, con datos del ${formatDateTime(known.fetchedAt)}.`), undefined, 9000);
          return null;
        }
        const refusal = await this.ready('user', 1, settings);
        if (refusal) return this.refusalText(refusal);
        const answer = await this.request('user', { op: 'user', username, bearer: this.bearer ?? '' }, 1, settings, this.unfiled);
        if (!answer.ok) return this.failure(answer, 'user');
        const project = { ...emptyProject(settings), spending: this.unfiled.splice(0) };
        mergeLookup(project, answer.users ?? [], new Date().toISOString());
        project.head = project.profiles[0].id;
        project.title = `@${project.profiles[0].username}`;
        this.setProject(project, 'unsaved');
        this.waitForPause();
        return null;
      },
      parseUsername,
    );
  }

  /** How many a click asks for: never more than X says the profile has. */
  private howMany(p: Profile, side: Side): number {
    const { perClick } = this.project!.settings;
    const total = p[side];
    if (!total) return perClick;
    const have = pageOf(p, side).state === 'none' ? 0 : broughtOf(this.project!, p.id, side);
    return Math.min(perClick, Math.max(1, total - have));
  }

  /** What was paid for and isn't on the map, so nobody thinks it was lost. */
  private quietText(added: string[]): string {
    const quiet = this.showAll ? 0 : added.filter((id) => !this.notable.has(id)).length;
    return quiet ? t(` ${quiet} of the new ones don’t stand out: “See all” shows them.`, ` ${quiet} de los nuevos no llaman la atención: están en “Ver todos”.`) : '';
  }

  private async getPeople(id: string, side: Side): Promise<void> {
    const project = this.project;
    const p = project?.profiles.find((x) => x.id === id);
    if (!project || !p || !(await this.connect())) return;
    const max = this.howMany(p, side);
    const usd = max * project.settings.pricePerProfile;
    const early = this.gate.check(side, max, project.settings);
    if (early && early.why !== 'pause') return this.sayRefusal(early);
    const page = pageOf(p, side);
    const last = askedAt(p, side);
    const ok = await confirmDialog({
      title: side === 'followers'
        ? page.state === 'more' ? t(`More followers of @${p.username}`, `Más seguidores de @${p.username}`) : t(`Followers of @${p.username}`, `Seguidores de @${p.username}`)
        : page.state === 'more' ? t(`More accounts @${p.username} follows`, `Más cuentas que sigue @${p.username}`) : t(`Accounts @${p.username} follows`, `Cuentas que sigue @${p.username}`),
      message: [
        ...(last ? [t(`You last asked for ${side === 'followers' ? 'its followers' : 'who it follows'} on ${formatDateTime(last)}. This brings the next ones: it doesn’t repeat those.`, `Consultaste ${side === 'followers' ? 'sus seguidores' : 'a quién sigue'} por última vez el ${formatDateTime(last)}. Esto trae los siguientes: no repite esos.`)] : []),
        ...(this.exampleNote() ? [this.exampleNote()] : []),
        h('span', {}, t('This asks X for up to ', 'Esto le pide a X hasta '), h('strong', {}, t(`${max} profiles`, `${max} perfiles`)), t(', about ', ', cerca de '), h('strong', {}, formatUsd(usd)), t(' at most.', ' como máximo.'), ' ', priceNote(project.settings)),
        t(`The session would reach about ${formatUsd(this.gate.spentUsd + usd)} of ${formatUsd(project.settings.capUsd)}.`, `La sesión llegaría a cerca de ${formatUsd(this.gate.spentUsd + usd)} de ${formatUsd(project.settings.capUsd)}.`),
      ],
      confirmLabel: t(`Ask for ${max}`, `Pedir ${max}`),
    });
    if (!ok || !this.bearer || this.project !== project) return;
    const refusal = await this.ready(side, max, project.settings);
    if (this.project !== project || !this.bearer) return;
    if (refusal) return this.sayRefusal(refusal);
    const token = page.state === 'more' ? page.token : null;
    const answer = await this.request(side, { op: side, id, max, token, bearer: this.bearer }, max);
    // Undo or another project may have replaced what was on screen meanwhile.
    if (!this.project?.profiles.some((x) => x.id === id)) return;
    if (!answer.ok) {
      if (answer.code === 'bad-request' && token) {
        const again = await confirmDialog({ title: t('Can’t go on from here', 'No se puede seguir desde aquí'), message: [problemText('bad-request'), t('You can start again from the first ones. Profiles you already have aren’t repeated on the map, but X may charge for them again.', 'Puedes empezar otra vez desde los primeros. Los perfiles que ya tienes no se repiten en el mapa, pero X puede volver a cobrarlos.')], confirmLabel: t('Start again', 'Empezar otra vez') });
        if (again) this.commit((q) => restart(q.profiles.find((x) => x.id === id)!, side));
        return;
      }
      if (answer.code === 'suspended' || answer.code === 'not-found') return this.goneFromX(id, answer.code);
      toast(this.failure(answer, side), undefined, 10_000);
      return;
    }
    let result = { added: [] as string[], known: [] as string[] };
    const now = new Date().toISOString();
    // What was just paid for must be in view.
    if (this.side !== side) this.side = 'all';
    this.keep((q) => {
      if (!q.profiles.some((x) => x.id === id)) return;
      const merged = mergeSide(q, id, side, answer.users ?? [], answer.next ?? null, now);
      if (q === this.project) result = merged;
    });
    const n = answer.users?.length ?? 0;
    toast(
      n
        ? t(`${n} ${side === 'followers' ? 'followers' : 'followed'}: ${result.added.length} new, ${result.known.length} you already had.${this.quietText(result.added)}`, `${n} ${side === 'followers' ? 'seguidores' : 'seguidos'}: ${result.added.length} nuevos, ${result.known.length} ya los tenías.${this.quietText(result.added)}`)
        : side === 'followers' ? t('X returned no followers.', 'X no devolvió seguidores.') : t('X returned nobody.', 'X no devolvió a nadie.'),
      { label: t('Save', 'Guardar'), onClick: () => this.save() },
      9000,
    );
  }

  /** One more profile in this project, joined to the rest or not. */
  private addProfile(name = ''): void {
    const project = this.project;
    if (!project) return;
    addProfileDialog({
      name: name || (project.example && !findByUsername(project, NEW_PROFILE) ? `@${NEW_PROFILE}` : ''),
      note: this.exampleNote(),
      usd: project.settings.pricePerProfile,
      known: (username) => (this.project && findByUsername(this.project, username)) ?? null,
      extras: { topics: project.topics, settings: project.settings },
      find: () => this.findProfiles(),
      parse: (text) => parseUsername(text, this.longestName),
      add: async (username, picks, usd) => {
        if (this.project?.head !== project.head) return null;
        const had = findByUsername(this.project, username);
        if (had && picks.length) {
          if (!(await this.connect())) return t('Connect with X first.', 'Conéctate primero con X.');
          const over = this.overCap(usd);
          if (over) return over;
          this.focus(had.id);
          // After this dialog closes.
          window.setTimeout(() => void this.runPicks(picks, { profile: had }));
          return null;
        }
        if (had) {
          // Looked for by name, so it matters to the person.
          if (!had.starred && had.id !== this.project.head) this.star(had.id);
          this.focus(had.id);
          toast(t(`Nothing was requested: you already had @${had.username}, from ${formatDateTime(had.fetchedAt)}.`, `No se consultó nada: ya tenías a @${had.username}, con datos del ${formatDateTime(had.fetchedAt)}.`), undefined, 9000);
          return null;
        }
        if (!(await this.connect())) return t('Connect with X to add it.', 'Conéctate con X para agregarlo.');
        const { settings } = this.project;
        const over = this.overCap(usd + settings.pricePerProfile);
        if (over) return over;
        const refusal = await this.ready('user', 1, settings);
        if (refusal) return this.refusalText(refusal);
        const answer = await this.request('user', { op: 'user', username, bearer: this.bearer ?? '' }, 1);
        if (!answer.ok) return this.failure(answer, 'user');
        const [user] = answer.users ?? [];
        if (!user || this.project?.head !== project.head) return null;
        const now = new Date().toISOString();
        this.keep((q) => {
          mergeLookup(q, [user], now);
          q.profiles.find((x) => x.id === user.id)!.starred = true;
        });
        this.focus(user.id);
        if (picks.length) window.setTimeout(() => void this.runPicks(picks, { profile: this.project!.profiles.find((x) => x.id === user.id) }));
        toast(t(`@${user.username} is in your project, highlighted.`, `@${user.username} ya está en tu proyecto, destacado.`), { label: t('Save', 'Guardar'), onClick: () => this.save() }, 9000);
        return null;
      },
    });
  }

  /** Go to an account that is named somewhere, or offer to add it. */
  private goOrAdd(username: string): void {
    const had = this.project && findByUsername(this.project, username);
    if (had) this.focus(had.id);
    else this.addProfile(`@${username}`);
  }

  private tips(): void {
    const count = this.suggested.size;
    tipsDialog(this.project?.settings ?? cleanSettings(undefined), this.project && count ? { count, open: () => {
      this.patternsState.filters = noFilters();
      this.patternsState.chart = 'pending';
      this.showPatterns();
    } } : null);
  }

  /** What is wrong with spending this much more, before asking for anything. */
  private overCap(usd: number): string | null {
    const settings = this.project?.settings ?? cleanSettings(undefined);
    const wouldSpend = this.gate.spentUsd + usd;
    return wouldSpend > settings.capUsd + 1e-9 ? this.refusalText({ why: 'cap', wouldSpend }) : null;
  }

  /** Checks with what else can be asked about a profile, a post or some words. Nothing is asked until the person confirms. */
  private askMore(about: Partial<ExtrasFor>): void {
    const project = this.project;
    if (!project) return;
    const { profile, post } = about;
    extrasDialog({
      ...about,
      topics: project.topics,
      settings: project.settings,
      title: profile ? t(`What else about @${profile.username}?`, `¿Qué más de @${profile.username}?`) : post ? t('What else about this post?', '¿Qué más de este tuit?') : t('What do you want to know?', '¿Qué quieres saber?'),
      note: this.exampleNote(),
      problem: (usd) => this.overCap(usd),
      go: (picks) => void this.runPicks(picks, { profile, post }),
    });
  }

  private moreOfTopic(topic: Topic): void {
    const { kind, text } = topic;
    if (kind === 'mentions') return this.askMore({ profile: this.project?.profiles.find((p) => p.id === text), only: ['mentions'], start: ['mentions'] });
    if (kind === 'replies') return this.askMore({ post: this.project?.posts.find((x) => x.id === text), only: ['replies'], start: ['replies'] });
    if (kind === 'list') return void this.askGroup('members', topic);
    if (kind === 'affiliates' || kind === 'found') return void this.askGroup(kind, topic);
    this.askMore({ words: kind === 'tag' ? `#${text}` : text, only: ['count', 'people'] });
  }

  private findProfiles(): void {
    const project = this.project;
    if (!project) return;
    const max = project.settings.perClick;
    const usd = max * project.settings.pricePerProfile;
    findDialog({ max, usd, settings: project.settings, note: this.exampleNote(), problem: () => this.overCap(usd), go: (words) => void this.runSteps([this.groupStep('found', aboutId('found', words))]) });
  }

  /** The next page of a group of people, after saying what it costs. */
  private async askGroup(kind: 'members' | 'affiliates' | 'found', about: About): Promise<void> {
    const project = this.project;
    if (!project) return;
    const max = project.settings.perClick;
    const usd = max * project.settings.pricePerProfile;
    const over = this.overCap(usd);
    if (over) return this.sayRefusal({ why: 'cap', wouldSpend: this.gate.spentUsd + usd });
    const had = project.topics.find((x) => x.id === about.id);
    const note = this.exampleNote();
    const ok = await confirmDialog({
      title: topicTitle(about, namesIn(project)),
      message: [
        ...(note ? [note] : []),
        t(`This asks X for up to ${max} profiles, about ${formatUsd(usd)} at most. They come to your project, loose if nothing joins them.`, `Esto le pide a X hasta ${max} perfiles, cerca de ${formatUsd(usd)} como máximo. Llegan a tu proyecto, sueltos si nada los une.`),
        priceNote(project.settings),
        ...(had?.page?.state === 'done' ? [t('X had no more: asking again starts over and costs again.', 'X no tenía más: pedirlo otra vez empieza de cero y cuesta de nuevo.')] : []),
      ],
      confirmLabel: t(`Ask for ${max}`, `Pedir ${max}`),
    });
    if (ok && this.project === project) await this.runSteps([this.groupStep(kind, about)]);
  }

  private groupStep(kind: 'members' | 'affiliates' | 'found', about: About): Step {
    const { settings, topics } = this.project!;
    const max = settings.perClick;
    const page = topics.find((x) => x.id === about.id)?.page;
    const token = page?.state === 'more' ? page.token : null;
    return this.step(topicTitle(about, namesIn(this.project!)), { profiles: max }, 'topics', kind, { kind, about: about.id }, (bearer) => (kind === 'found' ? { op: kind, words: about.text, max, token, bearer } : { op: kind, id: about.text, max, token, bearer }), (answer, now) => {
      const users = answer.users ?? [];
      const known = new Set(this.project!.profiles.map((p) => p.id));
      this.keep((q) => void mergeGroup(q, about, users, answer.next ?? null, now));
      return this.cameText(users.length, users.filter((u) => !known.has(u.id)).length);
    });
  }

  private cameText(people: number, added: number): string {
    return people ? t(`${people} ${people === 1 ? 'profile' : 'profiles'}, ${added} new.`, `${people} ${people === 1 ? 'perfil' : 'perfiles'}, ${added} ${added === 1 ? 'nuevo' : 'nuevos'}.`) : t('X returned nobody.', 'X no devolvió a nadie.');
  }

  /** One request that waits for its turn, and what to do with its answer. */
  private step(name: string, bill: Bill, screen: Step['screen'], endpoint: Endpoint, noted: { kind: SpendKind; about: string }, ask: (bearer: string) => Question, take: (answer: Extract<Answer, { ok: true }>, now: string) => string): Step {
    const head = this.project!.head;
    return {
      name,
      bill,
      screen,
      run: async () => {
        const settings = this.project?.settings;
        if (!settings || !this.bearer) return { ok: false, text: t('Connect with X first.', 'Conéctate primero con X.'), stop: true };
        const refusal = await this.ready(endpoint, bill, settings);
        if (refusal) return { ok: false, text: this.refusalText(refusal), stop: true };
        if (!this.bearer || this.project?.head !== head) return { ok: false, text: '', stop: true };
        const answer = await this.request(endpoint, ask(this.bearer), bill, settings, this.project.spending, noted);
        if (!this.project || this.project.head !== head) return { ok: false, text: '', stop: true };
        if (!answer.ok) return { ok: false, text: this.failure(answer, endpoint), stop: !['private', 'not-found', 'suspended', 'bad-request', 'example-only'].includes(answer.code) };
        return { ok: true, text: take(answer, new Date().toISOString()) };
      },
    };
  }

  /** Each thing the person checked, as a request. */
  private stepFor({ kind, topic, span }: Choice, { profile: p, post }: Partial<ExtrasFor>): Step {
    const project = this.project!;
    const { settings } = project;
    const max = howManyOf(kind, settings);
    const bill = billOf(kind, settings);
    const name = topic ? `${extraName(kind, max)}: ${topicTitle(topic, namesIn(project))}` : extraName(kind, max);
    const make = (endpoint: Endpoint, about: string, ask: (bearer: string) => Question, take: Parameters<App['step']>[6]) => this.step(name, bill, SCREEN[kind], endpoint, { kind: kind as SpendKind, about }, ask, take);
    /** Only what isn't here yet. */
    const missing = (list: { id: string }[] | undefined) => {
      const edges = span && edgesOf(list ?? []);
      return edges ? (span === 'new' ? { since: edges.newest } : { until: edges.oldest }) : {};
    };
    const people = (about: About, endpoint: Endpoint, question: (extra: { since?: string; until?: string; bearer: string }) => Question) =>
      make(endpoint, about.id, (bearer) => question({ ...missing(this.project!.topics.find((x) => x.id === about.id)?.uses), bearer }), (answer, now) => {
        const users = answer.users ?? [];
        const known = new Set(this.project!.profiles.map((x) => x.id));
        const uses = (answer.tweets ?? []).flatMap((x) => (x.author ? [{ id: x.id, at: x.at, author: x.author, kind: x.kind }] : []));
        this.keep((q) => void mergeTopicPeople(q, about, uses, users, now));
        return this.cameText(users.length, users.filter((u) => !known.has(u.id)).length);
      });
    const words = topic as (About & { kind: WordKind }) | undefined;
    const tweetsText = (n: number) => (n ? t(`${n} ${n === 1 ? 'tweet' : 'tweets'}.`, `${n} ${n === 1 ? 'tuit' : 'tuits'}.`) : t('No new tweets.', 'Ningún tuit nuevo.'));
    const pageToken = (page: Profile['listsPage']) => (page?.state === 'more' ? page.token : null);
    switch (kind) {
      case 'rhythm':
        return make('count', p!.id, (bearer) => ({ op: 'count', username: this.project!.profiles.find((x) => x.id === p!.id)?.username ?? p!.username, bearer }), (answer, now) => {
          const buckets = answer.buckets ?? [];
          this.keep((q) => mergeRhythm(q, p!.id, buckets, now));
          return t(`${buckets.reduce((n, x) => n + x.count, 0)} tweets in 7 days.`, `${buckets.reduce((n, x) => n + x.count, 0)} tuits en 7 días.`);
        });
      case 'tweets':
        return make('tweets', p!.id, (bearer) => ({ op: 'tweets', id: p!.id, max, ...missing(this.project!.profiles.find((x) => x.id === p!.id)?.tweets), bearer }), (answer, now) => {
          const tweets = (answer.tweets ?? []).map(({ author: _, ...x }) => x);
          this.keep((q) => mergeTweets(q, p!.id, tweets, now));
          return tweetsText(tweets.length);
        });
      case 'lists':
        return make('lists', p!.id, (bearer) => ({ op: 'lists', id: p!.id, max, token: pageToken(p!.listsPage), bearer }), (answer, now) => {
          const lists: XList[] = answer.lists ?? [];
          this.keep((q) => mergeLists(q, p!.id, lists, answer.next ?? null, now));
          return lists.length ? t(`${lists.length} ${lists.length === 1 ? 'list' : 'lists'}.`, `${lists.length} ${lists.length === 1 ? 'lista' : 'listas'}.`) : t('It is in no public list.', 'No está en ninguna lista pública.');
        });
      case 'affiliates':
        return { ...this.groupStep('affiliates', aboutId('affiliates', p!.id)), name };
      case 'mentions':
        return people(aboutId('mentions', p!.id), 'mentions', (extra) => ({ op: 'mentions', id: p!.id, max, ...extra }));
      case 'replies':
        return people(aboutId('replies', post!.id), 'search', (extra) => ({ op: 'search', conversation: post!.id, max, ...extra }));
      case 'people':
        return people(words!, 'search', (extra) => ({ op: 'search', topic: { kind: words!.kind, text: words!.text }, max, ...extra }));
      case 'count':
        return make('count', words!.id, (bearer) => ({ op: 'count', topic: { kind: words!.kind, text: words!.text }, bearer }), (answer, now) => {
          const buckets = answer.buckets ?? [];
          this.keep((q) => mergeTopicCount(q, words!, buckets, now));
          return t(`${buckets.reduce((n, x) => n + x.count, 0)} tweets in 7 days.`, `${buckets.reduce((n, x) => n + x.count, 0)} tuits en 7 días.`);
        });
      case 'times':
        return make('times', post!.id, (bearer) => ({ op: 'times', id: post!.id, max, token: pageToken(post!.timesPage), bearer }), (answer, now) => {
          const uses = (answer.tweets ?? []).flatMap((x) => (x.author ? [{ author: x.author, at: x.at }] : []));
          this.keep((q) => mergeTimes(q, post!.id, uses, answer.next ?? null, now));
          return uses.length ? t(`The time of ${uses.length} reposts.`, `La hora de ${uses.length} reposts.`) : t('X returned none.', 'X no devolvió ninguno.');
        });
    }
  }

  private async runPicks(picks: Choice[], about: Partial<ExtrasFor>): Promise<void> {
    if (!this.project || !picks.length) return;
    // A page may have moved since the dialog opened.
    const fresh = { profile: this.project.profiles.find((x) => x.id === about.profile?.id), post: this.project.posts.find((x) => x.id === about.post?.id) };
    await this.runSteps(picks.map((pick) => this.stepFor(pick, fresh)));
  }

  private async runSteps(steps: Step[]): Promise<void> {
    if (!(await this.connect())) return;
    await stepsDialog(steps, (screen) => {
      this.patternsState.chart = screen;
      this.showPatterns();
    });
  }

  /** The charts and the list, only with those the person highlighted. */
  private openStarred(): void {
    if (!this.project?.profiles.some((p) => p.starred)) return void toast(t('Nobody is highlighted yet. Open a profile and press “Highlight”.', 'Todavía no has destacado a nadie. Abre un perfil y pulsa “Destacar”.'));
    this.patternsState.filters = noFilters();
    this.patternsState.chart = 'starred';
    this.showPatterns();
  }

  /** A connection the person saw by themselves. X is never asked. */
  private noteConnection(id: string): void {
    const project = this.project;
    const p = project?.profiles.find((x) => x.id === id);
    if (!project || !p) return;
    noteDialog({
      from: p.username,
      others: project.profiles.filter((x) => x.id !== id).map((x) => x.username).sort((a, b) => a.localeCompare(b)),
      add: (text, direction) => {
        if (!this.project) return null;
        const name = parseUsername(text, this.longestName);
        if (!name) return t('Enter a username like @name.', 'Escribe un usuario como @nombre.');
        const q = findByUsername(this.project, name);
        if (!q) return t(`@${name} isn’t in your project. Add it first with “Profile…”, above the map (1 profile).`, `@${name} no está en tu proyecto. Agrégalo antes con “Perfil…”, arriba del mapa (1 perfil).`);
        if (q.id === id) return t('Choose a different profile.', 'Elige un perfil distinto.');
        const pairs: [string, string][] = [];
        if (direction !== 'followed') pairs.push([id, q.id]);
        if (direction !== 'follows') pairs.push([q.id, id]);
        const graph = new GraphIndex(this.project);
        if (pairs.every(([a, b]) => graph.follows(a, b))) return t('That connection is already on the map.', 'Esa conexión ya está en el mapa.');
        this.commit((x) => void noteFollows(x, pairs));
        toast(t('Connection noted.', 'Conexión anotada.'), { label: t('Undo', 'Deshacer'), onClick: () => this.undo() });
        return null;
      },
    });
  }

  private openPosts(): void {
    const project = this.project;
    if (!project) return;
    const max = project.settings.perClick;
    const other = project.example && Object.keys(POSTS).find((id) => !project.posts.some((x) => x.id === id));
    postsDialog({
      settings: project.settings,
      link: other ? postLink(other) : '',
      longest: this.longestName,
      note: this.exampleNote(),
      posts: project.posts,
      graph: new GraphIndex(project),
      max,
      usd: max * project.settings.pricePerProfile,
      onOpen: (post) => this.focus(postNodeId(post.id)),
      onAsk: (target) => {
        // Already here: show it instead of paying for it again.
        const had = this.project?.posts.find((x) => x.id === target.id);
        if (!had) return void this.getReposts(target);
        this.focus(postNodeId(had.id));
        toast(t(`Nothing was requested: you already had this post, from ${formatDateTime(had.repostsAt)}.`, `No se consultó nada: ya tenías este tuit, del ${formatDateTime(had.repostsAt)}.`), undefined, 9000);
      },
    });
  }

  /** The next people who reposted a post, new or already in the project. */
  private async getReposts(target: Pick<Post, 'id' | 'author'>): Promise<void> {
    const project = this.project;
    if (!project || !(await this.connect())) return;
    const had = project.posts.find((x) => x.id === target.id);
    const max = project.settings.perClick;
    const usd = max * project.settings.pricePerProfile;
    const early = this.gate.check('reposts', max, project.settings);
    if (early && early.why !== 'pause') return this.sayRefusal(early);
    const changed = () => {
      const all = usd + checks.usd();
      reach.textContent = t(`In total, about ${formatUsd(all)} at most. The session would reach about ${formatUsd(this.gate.spentUsd + all)} of ${formatUsd(project.settings.capUsd)}.`, `En total, cerca de ${formatUsd(all)} como máximo. La sesión llegaría a cerca de ${formatUsd(this.gate.spentUsd + all)} de ${formatUsd(project.settings.capUsd)}.`);
    };
    const reach = h('span', { 'aria-live': 'polite' });
    const checks = extraChecks({ post: had ?? { ...target, name: '', people: [], repostsAt: '', page: { state: 'none' } }, topics: project.topics, settings: project.settings }, () => changed());
    checks.update();
    const ok = await confirmDialog({
      title: had ? t('More people who reposted it', 'Más personas que lo repostearon') : t('Who reposted this post', 'Quiénes repostearon este tuit'),
      message: [
        ...(this.exampleNote() ? [this.exampleNote()] : []),
        h('span', {}, t('This asks X for up to ', 'Esto le pide a X hasta '), h('strong', {}, t(`${max} profiles`, `${max} perfiles`)), t(', about ', ', cerca de '), h('strong', {}, formatUsd(usd)), t(' at most.', ' como máximo.'), ' ', priceNote(project.settings)),
        t('X chooses who comes. If someone you already have is among them, X may charge for them again; on the map they aren’t repeated.', 'X decide quiénes vienen. Si entre ellos hay alguien que ya tienes, X puede volver a cobrarlo; en el mapa no se repite.'),
        h('div', { class: 'more-extras' }, h('strong', {}, t('What else do you want to ask?', '¿Qué más quieres consultar?')), checks.el),
        reach,
      ],
      confirmLabel: t(`Ask for ${max}`, `Pedir ${max}`),
    });
    if (!ok || !this.bearer || this.project !== project) return;
    const picks: Choice[] = checks.any() ? (checks.picks({ show: () => false } as never) ?? []) : [];
    const over = this.overCap(usd + checks.usd());
    if (over) return this.sayRefusal({ why: 'cap', wouldSpend: this.gate.spentUsd + usd + checks.usd() });
    const refusal = await this.ready('reposts', max, project.settings);
    if (this.project !== project || !this.bearer) return;
    if (refusal) return this.sayRefusal(refusal);
    const token = had?.page.state === 'more' ? had.page.token : null;
    const title = project.head;
    const answer = await this.request('reposts', { op: 'reposts', id: target.id, max, token, bearer: this.bearer }, max);
    // Another project may have been opened meanwhile (Undo keeps the same head).
    if (!this.project || this.project.head !== title) return;
    if (!answer.ok) return toast(this.failure(answer, 'reposts'), undefined, 10_000);
    const users = answer.users ?? [];
    if (!users.length && !had) return toast(t('X returned nobody: it may have no reposts, or only from private accounts.', 'X no devolvió a nadie: puede que no tenga reposts, o que sean solo de cuentas privadas.'), undefined, 9000);
    let result = { added: [] as string[], known: [] as string[] };
    const now = new Date().toISOString();
    this.keep((q) => {
      const merged = mergeReposts(q, { id: target.id, author: target.author }, users, answer.next ?? null, now);
      if (q === this.project) result = merged;
    });
    if (!had) this.focus(postNodeId(target.id));
    toast(t(`${users.length} people: ${result.added.length} new, ${result.known.length} already in your project.`, `${users.length} personas: ${result.added.length} nuevas, ${result.known.length} ya estaban en tu proyecto.`), { label: t('Save', 'Guardar'), onClick: () => this.save() }, 9000);
    if (picks.length) await this.runPicks(picks, { post: this.project.posts.find((x) => x.id === target.id) });
  }

  private sayRefusal(refusal: Refusal): void {
    toast(this.refusalText(refusal), refusal.why === 'cap' ? { label: t('Limits', 'Límites'), onClick: () => this.editLimits() } : undefined, 9000);
  }

  private async refreshProfile(id: string): Promise<void> {
    const project = this.project;
    const p = project?.profiles.find((x) => x.id === id);
    if (!project || !p || !(await this.connect())) return;
    const ok = await confirmDialog({ title: t(`Update @${p.username}`, `Actualizar @${p.username}`), message: [...(this.exampleNote() ? [this.exampleNote()] : []), t(`You already have its data from ${formatDateTime(p.fetchedAt)} (${formatRelative(new Date(p.fetchedAt))}).`, `Ya tienes sus datos del ${formatDateTime(p.fetchedAt)} (${formatRelative(new Date(p.fetchedAt))}).`), t(`Updating asks X for 1 profile, about ${formatUsd(project.settings.pricePerProfile)}. Your notes and categories don’t change.`, `Actualizar le pide a X 1 perfil, cerca de ${formatUsd(project.settings.pricePerProfile)}. Tus notas y categorías no cambian.`), priceNote(project.settings)], confirmLabel: t('Update', 'Actualizar') });
    if (!ok || !this.bearer || this.project !== project) return;
    const refusal = await this.ready('user', 1, project.settings);
    if (this.project !== project || !this.bearer) return;
    if (refusal) return this.sayRefusal(refusal);
    const answer = await this.request('user', { op: 'user', id, bearer: this.bearer }, 1);
    if (!this.project?.profiles.some((x) => x.id === id)) return;
    if (answer.ok) {
      const now = new Date().toISOString();
      this.keep((q) => void mergeLookup(q, answer.users ?? [], now));
      toast(t('Profile updated.', 'Perfil actualizado.'));
    } else if (answer.code === 'suspended' || answer.code === 'not-found') await this.goneFromX(id, answer.code);
    else toast(this.failure(answer, 'user'), undefined, 10_000);
  }

  /** X removed the profile: its rules ask to remove it here too. */
  private async goneFromX(id: string, code: string): Promise<void> {
    const ok = await confirmDialog({
      title: t('No longer on X', 'Ya no está en X'),
      message: [problemText(code), t('X’s rules ask you to delete the information of profiles it removes. Delete it from this project?', 'Las reglas de X piden borrar la información de los perfiles que elimina. ¿Borrarla de este proyecto?')],
      confirmLabel: t('Delete it', 'Borrarla'),
      cancelLabel: t('Not now', 'Ahora no'),
      danger: true,
    });
    if (ok) this.removeNow(id);
  }

  private editLimits(): void {
    if (!this.project) return;
    limitsDialog({
      settings: this.project.settings,
      used: this.sessionUsed(),
      onHistory: () => this.project && spendingDialog(this.project),
      connected: !!this.bearer,
      hasKeys: !this.project.example && !!(this.keys || this.bearer),
      onSave: (settings) => {
        if (!this.project) return;
        this.project.settings = settings;
        this.rev = ++this.revSeq;
        this.updateBar();
        this.drawDetails();
      },
      onConnect: () => void this.connect(),
      onForget: () => {
        this.keys = this.bearer = null;
        this.updateBar();
        toast(t('Keys forgotten. Your next request will ask for them.', 'Claves olvidadas. Tu próxima consulta te las pedirá.'));
      },
    });
  }

  // ------------------------------------------------------------------ Files

  private async mayLeave(): Promise<boolean> {
    // Leaving now would throw away an answer that X may already have charged for.
    if (this.gate.busy) {
      this.sayRefusal({ why: 'busy' });
      return false;
    }
    return (
      !this.isDirty ||
      confirmDialog({
        title: t('Leave without saving?', '¿Salir sin guardar?'),
        message: [this.project?.example ? t('The example goes back to how it was. Save it if you want to keep your changes.', 'El ejemplo vuelve a como estaba. Guárdalo si quieres conservar tus cambios.') : t('This project has changes you haven’t saved. If you go on, they’re lost, and getting those profiles again would cost you again.', 'Este proyecto tiene cambios sin guardar. Si sigues, se pierden, y volver a traer esos perfiles te costaría otra vez.')],
        confirmLabel: t('Leave without saving', 'Salir sin guardar'),
        cancelLabel: t('Stay', 'Quedarme'),
        danger: true,
      })
    );
  }

  private async closeProject(): Promise<void> {
    if (this.project && (await this.mayLeave())) this.setProject(null, null);
  }

  private async chooseFile(): Promise<void> {
    // Unsaved changes are asked about once a file has been chosen.
    this.fileInput.click();
  }

  private async openFile(file: File): Promise<void> {
    if (!(await this.mayLeave())) return;
    try {
      const parsed = parse(await file.text());
      let project: Project | null = parsed.kind === 'plain' ? parsed.project : null;
      let box: Box | null = parsed.kind === 'plain' ? parsed.credentials : null;
      let password: string | null = null;
      if (parsed.kind === 'encrypted') {
        await passwordDialog({
          title: t('Encrypted project', 'Proyecto cifrado'),
          message: t('Enter the password you chose when you saved it.', 'Escribe la contraseña que elegiste al guardarlo.'),
          open: async (value) => {
            const content = await decryptFile(parsed.box, value).catch(() => null);
            if (!content) return false;
            ({ project, credentials: box } = content);
            password = value;
            return true;
          },
        });
      }
      if (!project) return;
      if (!project.profiles.length) throw new FileError('damaged');
      this.keys = this.bearer = null;
      if (project.example) {
        drawPictures(project);
        this.exampleGate = new Gate();
      }
      this.setProject(project, 'saved');
      this.waitForPause();
      if (!box || project.example) return;
      const keys = box;
      const unlock = async (value: string) => {
        const found = await decryptCredentials(keys, value).catch(() => null);
        if (found) this.keys = found;
        return !!found;
      };
      if (password && (await unlock(password))) return;
      await passwordDialog({
        title: t('Your X keys are in this file', 'Tus claves de X están en este archivo'),
        message: t('Enter the password to use them. If you forgot it, open the project without them and type the keys again.', 'Escribe la contraseña para usarlas. Si la olvidaste, abre el proyecto sin ellas y escribe las claves de nuevo.'),
        skipLabel: t('Open without keys', 'Abrir sin claves'),
        open: unlock,
      });
    } catch (e) {
      const problem = e instanceof FileError ? e.problem : 'not-json';
      const message =
        problem === 'newer'
          ? t('This file was made with a newer version of SnakeHeads.', 'Este archivo se hizo con una versión más nueva de SnakeHeads.')
          : problem === 'damaged'
            ? t('This SnakeHeads file is damaged or empty.', 'Este archivo de SnakeHeads está dañado o vacío.')
            : t('This isn’t a SnakeHeads project.', 'Este archivo no es un proyecto de SnakeHeads.');
      toast(message, undefined, 9000);
    }
  }

  private save(): void {
    if (!this.project) return;
    saveDialog({ hasKeys: !this.project.example && !!this.keys, save: (choice) => this.write(choice) });
  }

  /** Returns null when saved, '' when cancelled, or a problem in words. */
  private async write(choice: SaveChoice): Promise<string | null> {
    const project = this.project!;
    const name = fileName(project);
    const rev = this.rev;
    try {
      const picker = (window as { showSaveFilePicker?: SavePicker }).showSaveFilePicker;
      // Chosen first: the browser only allows asking right after a click.
      const target = picker ? await picker.call(window, { suggestedName: name, types: [{ description: 'SnakeHeads', accept: { 'application/json': ['.json'] } }] }) : null;
      const text = await serialize(project, { credentials: choice.withKeys ? this.keys : null, encryptAll: choice.encryptAll, password: choice.password || undefined });
      if (target) {
        const out = await target.createWritable();
        await out.write(text);
        await out.close();
      } else {
        const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        h('a', { href: url, download: name }).click();
        window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return '';
      return t('Couldn’t save the file. Try another folder.', 'No se pudo guardar el archivo. Prueba en otra carpeta.');
    }
    this.savedRev = rev;
    this.updateBar();
    toast(t('Project saved.', 'Proyecto guardado.'));
    return null;
  }
}
