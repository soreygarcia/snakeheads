import type { LimitInfo } from './data/gate';
import type { Tweet, Use, WordKind, XList, XUser } from './data/model';
import { t } from './i18n';

interface Words {
  kind: WordKind;
  text: string;
}
/** Only tweets newer than one that is already here, or only older ones: nothing is paid for again. */
export interface Span {
  since?: string;
  until?: string;
}

export type Question =
  | { op: 'connect'; key: string; secret: string }
  | { op: 'user'; username: string; bearer: string }
  | { op: 'user'; id: string; bearer: string }
  | { op: 'reposts'; id: string; max: number; token: string | null; bearer: string }
  | { op: 'followers' | 'following'; id: string; max: number; token: string | null; bearer: string }
  | ({ op: 'tweets' | 'mentions'; id: string; max: number; bearer: string } & Span)
  | { op: 'times' | 'lists' | 'affiliates' | 'members'; id: string; max: number; token: string | null; bearer: string }
  | { op: 'found'; words: string; max: number; token: string | null; bearer: string }
  | { op: 'count'; username: string; bearer: string }
  | { op: 'count'; topic: Words; bearer: string }
  | ({ op: 'search'; topic: Words; max: number; bearer: string } & Span)
  | ({ op: 'search'; conversation: string; max: number; bearer: string } & Span);

export type Answer =
  | { ok: true; users?: XUser[]; tweets?: (Tweet & Partial<Pick<Use, 'author'>>)[]; lists?: XList[]; buckets?: { start: string; count: number }[]; next?: string | null; bearer?: string; limit?: LimitInfo }
  | { ok: false; code: string; limit?: LimitInfo; /** It never left this computer. */ notSent?: boolean };

/** One question to X, through the small server on this computer. It never tries again by itself. */
export async function askX(question: Question): Promise<Answer> {
  try {
    const res = await fetch('/api/x', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(question) });
    return (await res.json()) as Answer;
  } catch {
    return { ok: false, code: 'local', notSent: true };
  }
}

/** The same, about a post. */
export function postProblemText(code: string): string {
  if (code === 'not-found' || code === 'private' || code === 'suspended') return t('X doesn’t show this post. It may have been deleted, or its account may be private or suspended.', 'X no muestra este tuit. Puede que lo hayan borrado, o que su cuenta sea privada o esté suspendida.');
  if (code === 'bad-request') return t('X didn’t accept this request. Check the link. If you were getting more people, the saved place may have expired.', 'X no aceptó esta consulta. Revisa el enlace. Si estabas trayendo más personas, puede que el punto guardado ya no sirva.');
  return problemText(code);
}

/** A problem in plain words. */
export function problemText(code: string): string {
  switch (code) {
    case 'bad-credentials':
      return t('X doesn’t accept these keys. Check that you copied them in full, or make new ones at console.x.com.', 'X no acepta estas claves. Revisa que las copiaste completas, o genera unas nuevas en console.x.com.');
    case 'no-access':
      return t('Your X app has no permission for this. At console.x.com, check that it is active and on the pay-per-use plan.', 'Tu app de X no tiene permiso para esto. En console.x.com, revisa que esté activa y en el plan de pago por uso.');
    case 'no-credits':
      return t('Your X account has no credits left. You can add some at console.x.com.', 'Tu cuenta de X no tiene créditos. Puedes agregar en console.x.com.');
    case 'usage-capped':
      return t('You reached the spending or usage limit set in your X account. You can check it at console.x.com.', 'Llegaste al límite de gasto o de uso de tu cuenta de X. Puedes revisarlo en console.x.com.');
    case 'ip-blocked':
      return t('Your X account only accepts certain internet addresses, and this one isn’t among them. Change it in the settings at console.x.com.', 'Tu cuenta de X solo acepta ciertas direcciones de internet y esta no es una de ellas. Cámbialo en los ajustes de console.x.com.');
    case 'private':
      return t('This profile is private: X doesn’t share its followers or who it follows.', 'Este perfil es privado: X no comparte sus seguidores ni a quién sigue.');
    case 'suspended':
      return t('X has suspended this profile.', 'X suspendió este perfil.');
    case 'not-found':
      return t('X can’t find this profile. It may have been deleted, or have another username.', 'X no encuentra este perfil. Puede que lo hayan borrado o que tenga otro usuario.');
    case 'bad-request':
      return t('X didn’t accept this request. If you were getting more profiles, the saved place may have expired.', 'X no aceptó esta consulta. Si estabas trayendo más perfiles, puede que el punto guardado ya no sirva.');
    case 'too-many':
      return t('X asked to wait.', 'X pidió esperar.');
    case 'too-fast':
      return t('Too soon after the last request. Wait a few seconds.', 'Muy pronto después de la última consulta. Espera unos segundos.');
    case 'example-only':
      return t('The example only has its own characters, and it never asks X. For real profiles, close it and start a project.', 'El ejemplo solo tiene sus propios personajes y nunca consulta a X. Para perfiles reales, ciérralo y empieza un proyecto.');
    case 'x-down':
      return t('X is having problems right now. Try again later.', 'X tiene problemas en este momento. Inténtalo más tarde.');
    case 'timeout':
      return t('X took too long to answer. It may have charged for this request, so it was counted.', 'X tardó demasiado en responder. Puede que haya cobrado esta consulta, así que quedó contada.');
    case 'offline':
      return t('Couldn’t reach X. Check your internet connection.', 'No se pudo llegar a X. Revisa tu conexión a internet.');
    case 'local':
      return t('The app isn’t running on this computer. Open it again with a double click on its file, or with “npm start”.', 'La app no está corriendo en este computador. Ábrela de nuevo con doble clic en su archivo, o con “npm start”.');
    default:
      return t('X gave an answer the app doesn’t understand. Nothing was changed.', 'X dio una respuesta que la app no entiende. No se cambió nada.');
  }
}
