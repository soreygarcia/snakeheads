# SnakeHeads

Mira a mano quién sigue a quién en X, en un mapa fácil de recorrer.

*[English below](#english)*

## Descárgala y úsala

No necesitas saber programar. Solo toma unos minutos la primera vez. Elige cómo prefieres hacerlo: [con doble clic](#con-doble-clic), [con ayuda de una IA](#con-ayuda-de-tu-ia-favorita) o [con comandos](#con-comandos).

### Con doble clic

1. [⬇ Descarga SnakeHeads (ZIP)](../../archive/refs/heads/main.zip) y descomprímela: en Windows, clic derecho → **Extraer todo**; en Mac, doble clic.
2. Instala [Node.js](https://nodejs.org), el programa que la hace funcionar: descarga la versión que dice **LTS** y acepta todo como viene.
3. Abre la carpeta y haz doble clic en **Abrir SnakeHeads - Windows** o **Abrir SnakeHeads - Mac**.

La primera vez tarda unos minutos mientras se prepara. Después se abre sola en tu navegador: pulsa **ES** para verla en español y luego **Ver un ejemplo absurdo**. Deja abierta la ventana negra mientras la usas y ciérrala al terminar. Las próximas veces, solo repites el paso 3.

**¿Sale un aviso de seguridad?** Es normal la primera vez: tu computador avisa porque el archivo viene de internet y no está firmado por una empresa. Ábrelo solo si lo descargaste de esta página.
- **Windows:** pulsa **Más información** → **Ejecutar de todas formas**, o **Ejecutar**.
- **Mac:** cierra el aviso, entra a **Ajustes del Sistema** → **Privacidad y seguridad**, baja hasta ver el nombre del archivo y pulsa **Abrir igualmente**.

### Con ayuda de tu IA favorita

¿Te abruman las instalaciones y los comandos? Deja que una IA te acompañe (ChatGPT, Claude, Gemini, Copilot o la que uses):

1. [⬇ Descarga SnakeHeads (ZIP)](../../archive/refs/heads/main.zip).
2. Copia este texto con el botón que sale en su esquina, pégalo en tu IA y sigue lo que te diga:

```text
Ayúdame a instalar y abrir una app llamada SnakeHeads en mi computador.
No sé de tecnología: háblame en español, con palabras sencillas, y dame
UN SOLO paso a la vez. Espera a que te diga "listo" antes de seguir.

Lo que debes saber:
- Ya descargué el ZIP de la app. Primero ayúdame a descomprimirlo.
- Necesita Node.js, versión LTS, 22.12 o más nueva. Revisa primero si ya
  lo tengo. Si no, se descarga solo de https://nodejs.org
- La forma más fácil: doble clic en "Abrir SnakeHeads - Windows.bat" o en
  "Abrir SnakeHeads - Mac.command", dentro de la carpeta. Si sale un aviso
  de seguridad, explícame qué significa y cómo seguir.
- Si eso falla, los comandos se escriben en una terminal abierta en la carpeta que
  contiene el archivo package.json. En Windows usa cmd, no PowerShell.
  La primera vez: npm install. Para abrirla: npm start
- Se abre en el navegador, en http://127.0.0.1:5757, y la terminal debe
  quedar abierta mientras la uso. Se cierra con Ctrl+C.
- Si tienes acceso a la carpeta, el archivo README.md explica el resto.

Cómo debes ayudarme:
- Empieza preguntándome si uso Windows o Mac.
- Dime exactamente dónde hacer clic y qué debo ver si salió bien.
- Si algo falla, pídeme que te copie el mensaje o te mande una captura.
- Si puedes hacer los pasos por mí, explícame cada uno y pídeme permiso
  antes de hacerlo.
- No cambies los archivos de la app ni instales nada distinto de Node.js
  y lo que trae npm install.
- NUNCA me pidas mis claves de X, contraseñas ni datos de pago, y
  recuérdame no pegarlos en este chat. Las claves solo se escriben dentro
  de la app, y para ver el ejemplo no hacen falta.

Terminamos cuando la app esté abierta y yo haya pulsado "ES" y después
"Ver un ejemplo absurdo". Al final, dime en pocos pasos cómo abrirla otra
vez mañana.
```

Hay dos tipos de IA, y el texto sirve para ambos. Las de **chat** te dicen qué hacer y tú lo haces. Las que **trabajan en tu computador** (como Claude Code o Codex) pueden hacerlo por ti: ábrelas en la carpeta de la app y lee lo que te piden antes de aceptar.

**Nunca le pases a una IA tus claves de X ni tus archivos de proyecto.** Una IA también se puede equivocar: si te pide algo raro, compáralo con los pasos de esta página.

### Con comandos

**1. Descarga la app:** [⬇ Descargar SnakeHeads (ZIP)](../../archive/refs/heads/main.zip). Después descomprímela: en Windows, clic derecho → **Extraer todo**; en Mac, doble clic.

**2. Instala Node.js**, el programa que la hace funcionar. Entra a [nodejs.org](https://nodejs.org), descarga la versión que dice **LTS** (22.12 o más nueva) y acepta todo como viene.

**3. Abre una terminal en la carpeta.** Es una ventana para escribir órdenes. Primero abre la carpeta que descomprimiste, hasta ver un archivo llamado `package.json`.
- **Windows:** haz clic en la barra de arriba, donde aparece la ruta, escribe `cmd` y pulsa Enter.
- **Mac:** abre la app **Terminal**, escribe `cd` y un espacio, arrastra la carpeta a esa ventana y pulsa Enter.

**4. Escribe esto y pulsa Enter.** Solo la primera vez; espera a que termine:

```
npm install
```

**5. Abre la app.** Las próximas veces solo repites el paso 3 y este:

```
npm start
```

Se abre sola en tu navegador. Pulsa **ES** arriba para verla en español, y luego **Ver un ejemplo absurdo** para conocerla **sin claves y sin pagar nada**.

¿El enlace del ZIP no abre? Usa el botón verde **Code** → **Download ZIP**. ¿Otro problema? Mira [Si algo no funciona](#si-algo-no-funciona).

## Qué puedes ver

Sirve, por ejemplo, para entender cómo se conectan entre sí los **influencers que hablan de cambio climático**: a quién siguen, quién los sigue a la vez y qué tienen en común.

![El mapa: un pingüino con 4.000 abanicos en el centro y sus seguidores alrededor](docs/mapa.webp)

*Las imágenes son del ejemplo que trae la app. Nadie ahí existe: ni el pingüino, ni la nube que odia mojarse.*

| | |
| --- | --- |
| **A quién sigue y quién lo sigue.** Cada lado con su color, o uno solo a la vez.<br>![Solo las cuentas que sigue el pingüino](docs/seguidos.webp) | **Por qué alguien llama la atención.** Siempre con la razón; tú decides.<br>![Sugerencia sobre el gato del termostato, que cambió de usuario](docs/sugerencia.webp) |
| **Quiénes se parecen, aunque no se sigan.** Mismo enlace, biografía, lugar o día de creación.<br>![Mapa de parecidos, con un grupo de copos de nieve idénticos](docs/parecidos.webp) | **En qué orden llegaron y cuándo nacieron.** Varias cuentas nuevas seguidas se notan enseguida.<br>![Seguidores en orden de llegada](docs/llegada.webp) |

**Tus destacados, lado a lado**, con cómo se unen y una ficha de cada uno:

![El oso polar en chancletas, todavía suelto, y los demás destacados](docs/destacados.webp)

**Quiénes publican a la misma hora.** Cada fila es una cuenta; los copos de nieve se despiertan todos a la vez:

![Siete días, hora por hora: seis copos de nieve publican exactamente a las mismas horas](docs/semana.webp)

| | |
| --- | --- |
| **Cuándo se habló de algo, y quiénes.** El pico de un hashtag y las cuentas que lo publicaron con segundos de diferencia.<br>![El pico de #UnSoplitoMás, con 14 perfiles que publicaron en 38 segundos](docs/temas.webp) | **A quién amplifican.** Las cuentas que varios repostean, responden o citan.<br>![La empresa de abanicos, la más amplificada](docs/amplifican.webp) |
| **Tú eliges qué consultar.** Todo empieza apagado y con su costo al lado.<br>![Opciones para consultar más de un perfil, con el costo de cada una](docs/consultar.webp) | **Cuánto has gastado**, por tipo de consulta y por fecha.<br>![El historial de gasto del ejemplo](docs/gasto.webp) |

### El ejemplo

En la pantalla de inicio, pulsa **Ver un ejemplo absurdo**. Trae influencers del clima totalmente inventados y todos los botones funcionan: traer seguidores y seguidos, agregar perfiles, consultar sus tuits o listas, reposts, patrones, categorías y guardar. No necesita claves, no consulta a X y no cuesta nada; el gasto que muestra es de mentira. Sus usuarios tienen más letras de las que X permite, para que no coincidan con nadie real.

## Úsala con perfiles reales

> **Antes de empezar.** Son perfiles de personas reales y una sospecha no es una prueba. La app solo muestra: no da puntajes ni dice quién es un bot. Cada persona usa sus propias claves de X, y **para qué, cómo y cuándo la usa es decisión y responsabilidad suya**, no de quien la creó ([más abajo](#responsabilidad)). Las [reglas de X](https://docs.x.com/developer-terms/policy) restringen investigar a sus usuarios e identificar bots sin su permiso escrito.

Necesitas una cuenta de desarrollador de X, con tu propia app y créditos. **X cobra por cada perfil que traes** (cerca de 0,01 USD) y por cada tuit o lista (cerca de 0,005 USD). Son precios revisados el 1 de enero de 2027; mira los [precios de hoy en X](https://docs.x.com/x-api/getting-started/pricing). La app siempre te dice el costo y te pregunta antes.

### 1. Consigue tus claves de X

Estos pasos también están en la pantalla de inicio de la app.

1. Entra a [console.x.com](https://console.x.com) con tu cuenta de X y acepta su acuerdo. Cuenta con la verdad para qué la vas a usar.
2. Pulsa **New App** o **Create App** y escribe su nombre, descripción y uso. **¿Ya tienes una antigua?** No crees otra: ábrela en **Apps**, entra a **Keys and tokens** y regenera las claves. Las anteriores dejan de servir.
3. Copia la **API Key** y su **Secret**: son la Consumer Key y su Secret. Si X solo te da un **Bearer Token**, también sirve. X las muestra una sola vez: guárdalas en un gestor de contraseñas, y no las compartas ni las pegues en un chat.
4. Compra pocos créditos y pon un límite de gasto (**Spending limit**). Deja apagada la recarga automática (**Auto-recharge**) si no quieres cobros automáticos.

X puede cambiar sus pantallas; esta es su [guía oficial](https://docs.x.com/x-api/getting-started/getting-access).

### 2. Empieza tu primer proyecto

1. Pulsa **ES** arriba para verla en español.
2. Pulsa **Proyecto nuevo**, escribe tus dos claves y pulsa **Conectar**.
3. Escribe el usuario por el que quieres empezar, por ejemplo `@usuario`, y pulsa **Traer perfil**.
4. Pulsa **Traer 20 seguidores**. La app te dice cuánto costaría y te pide confirmar.
5. Haz clic en cualquier perfil del mapa para ver sus datos, escribir notas o ponerle tus categorías. Un perfil puede tener varias: cada una da un color a su borde.
6. Pulsa **Guardar**. Nada se guarda solo: si cierras sin guardar, se pierde.

Cómo leer el mapa: cada flecha va de quien sigue hacia la persona seguida. Las líneas azules son seguidores del perfil del centro; las rosadas, cuentas que él sigue; las grises con dos flechas, quienes se siguen mutuamente. Las líneas naranjas son seguidores que también están conectados entre sí. Eso no prueba nada por sí solo.

### Cada vez que termines

Guarda tu proyecto y cierra la ventana negra, o pulsa `Ctrl+C` en ella (también en Mac). Mientras usas la app, **deja la terminal abierta**: si la cierras, deja de traer perfiles. Si la app no se abre sola, escribe `http://127.0.0.1:5757` en la barra de direcciones del navegador.

### Si algo no funciona

| Qué ves | Qué hacer |
| --- | --- |
| `npm` no se reconoce, o `command not found` | Falta Node.js, o la terminal estaba abierta mientras lo instalabas. Cierra la terminal, abre otra y repite. |
| “La ejecución de scripts está deshabilitada” (Windows) | Estás en PowerShell. Usa `cmd`, como en el paso 3 de [Con comandos](#con-comandos), o el doble clic. |
| `package.json` no se encuentra, o `ENOENT` | La terminal está en otra carpeta. Repite el paso 3 de [Con comandos](#con-comandos) en la carpeta que contiene `package.json`. |
| `tsc` o `vite` no se encuentra | Falta preparar la app: escribe `npm install`. Si ya lo hiciste, revisa que la ruta de la carpeta no tenga el signo `&`. |
| “Puede que SnakeHeads ya esté abierto” | Ya hay otra SnakeHeads abierta. Busca su terminal y ciérrala con `Ctrl+C`. |
| X no acepta las claves | Cópialas otra vez completas, sin espacios. Deben ser la Consumer Key y su Secret, o el Bearer Token en su propia casilla; no el Client ID ni el Access Token. |
| No quedan créditos | Agrega créditos en [console.x.com](https://console.x.com). |
| X pidió esperar | La app te dice a qué hora puedes seguir. No hay que hacer nada más. |
| Olvidaste la contraseña de un archivo | No se puede recuperar. Si solo protegía las claves, vuelve a escribirlas. |

Si pides ayuda, copia el mensaje que ves, pero **nunca envíes tus claves**.

### Para actualizarla

Si la descargaste como ZIP: descárgalo otra vez, descomprímelo en una carpeta nueva y ábrela con doble clic, o repite `npm install`. Si usas Git (`git clone` la primera vez), basta con `git pull` en la carpeta; repite `npm install` solo si `npm start` dice que falta algo. Tus proyectos son archivos aparte y no cambian.

## Responsabilidad

**Para qué, cómo y cuándo se usa SnakeHeads es decisión y responsabilidad exclusiva de cada persona que la usa, no de su creadora.** Si la usas, aceptas que:

- **Tú decides** a quién consultas, qué concluyes y qué haces con esa información. La app solo muestra datos públicos: no acusa a nadie ni recomienda actuar contra nadie.
- **Tú respondes** por cumplir las reglas de X y las leyes de tu país, incluidas las de datos personales, y por los daños que causes a otras personas.
- **Tú pagas** lo que X cobre a tu cuenta. Los costos que muestra la app son aproximados.
- **No la uses** para acosar, exponer, amenazar o señalar públicamente a nadie.

Su creadora no participa en el uso que le des, no lo conoce ni lo respalda: la app corre en tu propio computador y quien publica este código no ve qué consultas ni recibe tus datos o tus claves. Es un proyecto independiente, sin relación con X, y se ofrece tal como está, sin garantías.

El código tiene [licencia MIT](LICENSE): puedes usarlo, copiarlo y modificarlo libremente si conservas ese aviso.

**¿Te inspiró?** Si haces algo a partir de SnakeHeads o de su idea, aunque lo escribas desde cero, se agradece que menciones el proyecto, con un enlace a este repositorio, y a Sorey García, de quien es la idea original.

## Qué hace cada cosa

### Colores por seguidos y seguidores

En el mapa, un borde dorado con brillo marca las cuentas con 100 seguidores o más y al menos 10 veces más seguidores que seguidos. Un borde morado marca las que siguen a 100 o más y al menos 10 veces más de las que las siguen. Es una pista para mirar mejor, no dice si una cuenta es real o falsa. Se apaga en **Colores**, arriba a la derecha.

### Quiénes salen en el mapa

Para que no se llene, el mapa muestra solo a los que llaman la atención: los que brillan, los sugeridos, los destacados, los que tienen categoría o notas tuyas, las cuentas que consultaste y quienes las unen. Quien sigue a muchos pero no tiene seguidores o nunca ha publicado no sale solo por eso. **Ver todos**, en la barra de abajo, muestra al resto. **Ver lista de ocultos** abre una lista con ellos, con buscador, para curiosear: pulsa uno y vas a su perfil, sin costo. Nada se borra.

### Seguidores y seguidos

El panel tiene dos botones: **Traer seguidores** (quién lo sigue) y **Traer seguidos** (a quién sigue). Son dos listas distintas: cada una se pide y se paga aparte, con su propia fecha, y sigue donde quedó. Si alguien ya está en tu proyecto no se repite en el mapa, pero X puede cobrarlo otra vez al traer la otra lista.

Arriba del mapa, **Todos**, **Seguidores** y **Seguidos** eligen qué ver alrededor del perfil del centro. No cuesta nada: solo usa lo que ya trajiste. En los proyectos de antes, todo lo que trajiste son seguidores.

### Agregar un perfil a mano

Pulsa **+ Perfil…** arriba del mapa y escribe el usuario. Se agrega a tu proyecto sin cambiar el perfil principal, aunque quede suelto. Trae sus seguidores de a pocos: cuando algo lo una con el principal, el panel muestra el **Camino hasta** él. Agregarlo cuesta 1 perfil; si ya lo tenías, nada.

¿No sabes el usuario? En la misma ventana puedes **buscar perfiles por una palabra**.

### Consejos

El bombillo de arriba, y el enlace de la pantalla de inicio, abren **Consejos**. En resumen:

- **Sí:** quienes unen a dos de tus perfiles, cuentas con pocos seguidores, las que varios amplifican y a quién sigue alguien que sigue a pocos.
- **No:** seguidores de cuentas enormes (20 no representan a 100.000), cuentas privadas, medios, marcas y famosos solo porque muchos los siguen, particulares que no tienen que ver con tu pregunta ni menores de edad.
- **Para gastar menos:** empieza con una pregunta, usa primero lo gratis (Patrones, filtros, abrir en X), luego lo más barato (tuits por hora), ve de 20 en 20 y guarda después de cada consulta.

### Consultar más

El botón **Consultar más…** está en el panel de cada perfil y en el de cada tuit. Las mismas opciones salen al agregar un perfil y al pedir los reposts de un tuit. Todo empieza apagado: marca solo lo que necesites y mira el total antes de confirmar.

| Qué puedes pedir | Costo aproximado | Dónde se mira (Patrones → Qué publican) |
| --- | --- | --- |
| Cuántos tuits publicó por hora, últimos 7 días | 0,005 USD | La semana · Horas del día |
| Sus últimos tuits: a quién repostea, responde o cita, y qué hashtags y enlaces usa | 0,10 por 20 | A quién amplifican · Qué repiten |
| Quiénes la mencionan | 0,30 por 20 | Temas y grupos |
| Listas públicas donde está (y luego, sus miembros) | 0,10 por 20 | Listas en común |
| Cuentas afiliadas a una organización | 0,20 por 20 | Temas y grupos |
| Cuánto se usó un hashtag, enlace o frase, últimos 7 días | 0,005 USD | Temas y grupos |
| Quiénes lo publicaron, últimos 7 días | 0,30 por 20 | Temas y grupos |
| De un tuit: a qué hora lo reposteó cada quien | 0,10 por 20 | Hora de los reposts |
| De un tuit: quiénes respondieron, últimos 7 días | 0,30 por 20 | Temas y grupos |

Costos calculados con los precios de X revisados el 1 de enero de 2027. Mira los [precios de hoy en X](https://docs.x.com/x-api/getting-started/pricing).

- Si marcas varias, salen una por una, con 3 segundos de pausa. Puedes parar cuando quieras, y la app para sola si X pide esperar.
- Si ya tienes algo, dice de cuándo es. De los tuits puedes pedir solo lo nuevo o los más antiguos; lo que llega se suma a lo que había, sin repetirse.
- **La app no guarda lo que dicen los tuits.** El texto se descarta en tu computador: solo quedan la fecha, el tipo, a quién va dirigido y sus hashtags y enlaces.

### Cuentas y hashtags de una biografía

En el panel, cada **@cuenta** que aparece en la biografía se puede pulsar. Si ya está en tu proyecto, vas a ella sin costo. Si no está, lleva un **+**: la app te dice el costo (1 perfil) y te pregunta antes de agregarla. Queda destacada y puede quedar suelta, porque nombrar a alguien no es seguirlo.

Los **#hashtags** también se pueden pulsar: se abren en X, en una pestaña nueva, sin costo.

### Sugerencias y destacados

El panel de cada perfil sugiere **destacarlo** o **ignorarlo por ahora**, siempre con la razón: por ejemplo, conecta dos de tus perfiles, comparte biografía o enlace con otros, publica 50 veces o más al día, o tiene muy pocos seguidores para mirar. Cuando la razón es algo compartido, debajo salen quiénes son los otros: pulsa uno para ir a él. Es sobre dónde mirar y gastar, no dice quién es la cuenta, y la app nunca destaca ni ignora por su cuenta. En el mapa, los sugeridos llevan ☆ y una onda que late hasta que los destacas o pulsas **Ya lo vi** (vuelve solo si aparece una razón nueva); se apaga en **Colores**. Los perfiles que agregas a mano sí quedan destacados. Pulsa **Destacados**, arriba del mapa, para ver solo a ellos, con su propio mapa.

### Abrir sus páginas en X

El panel de cada perfil tiene **Abrir en X**: seguidores, seguidores verificados, seguidos, respuestas, fotos y más. Se abren en tu navegador y no gastan API. También puedes pulsar **Seguidores** o **Seguidos** bajo los números.

### Anotar una conexión a mano

Si viste en X que alguien de tu proyecto sigue a otro, abre su perfil y pulsa **Anotar una conexión…**. No cuesta nada. Se dibuja con línea punteada y siempre dice que la anotaste tú, porque la app no la comprueba. Si después X la confirma al traer seguidores, pasa a línea normal.

### Quiénes repostearon un tuit

Pulsa **Reposts…** arriba del mapa y pega el enlace del tuit. Se abre en una vista aparte, solo con ese tuit y las personas que lo repostearon; **Volver al mapa** te regresa. En el mapa de perfiles los tuits no salen: si quieres ver los de alguien, abre su perfil y pulsa **Mostrar en el mapa**, en **Reposts**. Se quitan solos al pasar a otro perfil. Los que ya consultaste están en la lista de **Reposts…**, sin costo. Cuesta lo mismo que traer seguidores y siempre pregunta antes. Los likes no se pueden traer: X no los comparte con este tipo de acceso. Tampoco vienen las citas.

### La vista Patrones

Arriba a la izquierda del mapa puedes pasar a **Patrones**. Usa solo los perfiles que ya tienes: no consulta a X ni cuesta nada. Pulsa a alguien, en el gráfico o en la lista, para verlo en el centro del mapa, aunque esté suelto; al volver, tus filtros siguen puestos. En la lista, los datos con borde de color son los que hacen brillar a un perfil en el mapa: pasa el mouse para leer por qué, o pulsa una de las etiquetas de arriba para ver solo a esos.

Todo está repartido en cinco preguntas:

**Cuándo nacieron**
- **Fecha de creación** y **Día y hora** (UTC): las cuentas creadas por las mismas fechas quedan juntas.
- **Orden de llegada:** los seguidores de cada cuenta en el orden en que X los dio. Sirve para ver varias cuentas nuevas seguidas.

**Cómo se comportan**
- **Ritmo** y **Ritmo reciente:** publicaciones por día, desde siempre y entre las dos últimas fechas en que llegó de X.
- **Seguidos y seguidores**, **Publicaciones y likes** (sus reposts también cuentan), **Fotos y videos** y **Seguidores verificados.**

**Qué publican** (solo de las cuentas en las que lo pediste con **Consultar más…**)
- **La semana** y **Horas del día:** cuándo publica cada quien. Quienes publican a la vez quedan alineados.
- **A quién amplifican** y **Qué repiten:** cuentas, hashtags y enlaces, primero los que varios tienen en común.
- **Temas y grupos:** el pico de un hashtag, enlace o frase y quiénes lo publicaron; menciones, respuestas, miembros de listas, afiliadas y búsquedas.
- **Hora de los reposts:** quiénes repostearon con segundos de diferencia.
- **Listas en común:** quiénes están en las mismas listas públicas.

**Qué comparten**
- **En común:** mismo enlace, biografía, nombre, ubicación, mención o día de creación. Puede ser casualidad.
- **Mapa de parecidos:** lo mismo dibujado, para ver quién se une con quién aunque no se sigan.
- **Rasgos juntos:** cuántos tienen a la vez cosas como no tener biografía, portada o foto. Un rasgo solo dice poco.
- **Ubicaciones** y **Palabras y emojis**, de lo más repetido a lo menos. Cada quien escribe lo que quiere.
- **Comparar grupos:** los seguidores que trajiste de cada cuenta, en porcentajes. Pulsa uno para ver quiénes son.

**Quiénes son**
- **Destacados:** un mapa solo con ellos y quienes los unen, y una ficha de cada uno para comparar. También se abre con el botón **Destacados**.
- **Por mirar:** las sugerencias una por una, con **Destacar**, **Ya lo vi** y **Siguiente**.
- **Galería:** fotos, nombres y biografías de un vistazo.

Los filtros están en dos menús. **Todas las cuentas** deja ver solo los seguidores (y los seguidos, si los trajiste) de una o varias de tus cuentas. **Filtros** separa por la relación entre seguidos y seguidores, por un mínimo de seguidores, por quienes repostearon un tuit o están en un tema, solo los destacados o solo quienes tienen datos de lo que publican. La estrella la pones tú; la app no destaca a nadie por su cuenta.

Arrastra sobre un gráfico para elegir un grupo (con Shift agregas más). El grupo sigue elegido en los otros gráficos y puedes ponerle categorías tuyas. La lista de abajo se ordena al pulsar cada título. Un patrón es una pista para mirar mejor, no una prueba, y los seguidores que trajiste no representan a todos.

### Historial de gasto

El botón del reloj, junto al gasto de la sesión, muestra lo que ha costado el proyecto: el **total**, por **tipo de consulta** (seguidores, reposts, tuits, menciones, listas…) y por **fecha**. Pulsa un día para ver cada consulta. Se guarda en el archivo del proyecto, y “Deshacer” no lo borra. Cada archivo lleva solo su propio gasto. Si tu archivo es anterior a esta función, la app calcula lo pasado con las fechas que ya tenía.

### Para no pagar dos veces

- Cada consulta pide todos los datos públicos del perfil que X da por el mismo precio. Si un perfil vuelve a llegar con cambios, el panel muestra qué cambió entre las dos fechas.
- El mapa muestra bajo el nombre la fecha de cada perfil que consultaste, y un anillo en los que ya tienen seguidores consultados. El panel muestra la fecha y la hora de todos.
- “Traer más” sigue donde quedaste. Actualizar un perfil te dice primero de cuándo son los datos que ya tienes.
- Si empiezas un proyecto con alguien que ya está en el proyecto abierto, la app usa esos datos sin consultar a X.
- “Deshacer” nunca borra lo que trajiste de X. Solo se quita si lo eliminas tú.
- **Guarda después de consultar.** Lo que no guardas se pierde, y traerlo otra vez cuesta otra vez. Para seguir con alguien, abre su archivo en vez de empezar un proyecto nuevo.

## English

Look by hand at who follows whom on X.

**The easy way:** [download the ZIP](../../archive/refs/heads/main.zip), unzip it, install [Node.js](https://nodejs.org) (the **LTS** version) and double-click **Abrir SnakeHeads - Windows** or **Abrir SnakeHeads - Mac**. The first time takes a few minutes. If a security warning shows up: on Windows, **More info** → **Run anyway**; on Mac, **System Settings** → **Privacy & Security** → **Open Anyway**. It appears because the file comes from the internet and isn't signed by a company; only go on if you downloaded it from this page.

**Want company?** [Download the ZIP](../../archive/refs/heads/main.zip), then copy this into your favorite AI and follow along:

```text
Help me install and open an app called SnakeHeads on my computer. I'm not
technical: use plain words and give me ONE step at a time. Wait for me to
say "done" before going on.

What you need to know:
- I already downloaded the app's ZIP. First help me unzip it.
- It needs Node.js, LTS version, 22.12 or later. Check first whether I
  have it. If not, get it only from https://nodejs.org
- The easiest way: double-click "Abrir SnakeHeads - Windows.bat" or
  "Abrir SnakeHeads - Mac.command" in the folder. If a security warning
  shows up, tell me what it means and how to go on.
- If that fails, commands go in a terminal opened in the folder that contains the file
  package.json. On Windows use cmd, not PowerShell.
  The first time: npm install. To open it: npm start
- It opens in the browser at http://127.0.0.1:5757, and the terminal must
  stay open while I use it. Ctrl+C closes it.
- If you can read the folder, README.md explains the rest.

How to help me:
- Start by asking whether I use Windows or Mac.
- Tell me exactly where to click and what I should see if it worked.
- If something fails, ask me to copy the message or send a screenshot.
- If you can do the steps for me, explain each one and ask me first.
- Don't change the app's files or install anything other than Node.js and
  what npm install brings.
- NEVER ask for my X keys, passwords or payment details, and remind me not
  to paste them here. Keys are only typed inside the app, and the example
  doesn't need them.

We're done when the app is open and I have pressed "See a silly example".
At the end, tell me briefly how to open it again tomorrow.
```

Never give an AI your X keys or your project files.

**Or with commands:**

1. [Download the ZIP](../../archive/refs/heads/main.zip) and unzip it.
2. Install [Node.js](https://nodejs.org): the **LTS** version, 22.12 or later.
3. Open a terminal in that folder. The first time, run `npm install`.
4. Run `npm start`. It opens in your browser. Press `Ctrl+C` to stop.

The light bulb opens **Tips**: who is worth asking about, who isn't, and how to make your budget last.

You can also ask, with checks that start off and show their price, for an account's tweets per hour, its latest tweets (who it amplifies, never the text), mentions and lists, for how much a hashtag, link or phrase was used and by whom, and for when each one reposted a post. Everything you ask for has its own screen in **Patterns → What they post**.

To look around first, press **See a silly example** on the start screen: invented climate influencers, every button working, no keys, no requests to X and no cost. A real use could be seeing how influencers who talk about climate change are connected.

You need the Consumer Key and Secret (or the Bearer Token) of your own X app, plus credits; the start screen explains how to get them. You type them in the app when you start a project, never in a file here. Every request comes from a click, one at a time, up to 50 followers, with the approximate cost shown first and a session cap. The prices in the app were checked on January 1, 2027; see [today's prices on X](https://docs.x.com/x-api/getting-started/pricing). Nothing is stored in the browser except language and theme. Projects are saved where you choose: without keys (recommended), with your keys encrypted, or fully encrypted. A forgotten password can't be recovered.

**What you use SnakeHeads for, how and when is your own decision and your sole responsibility, not its creator's.** You answer for what you look up, conclude and do with it, for following X's rules and your country's laws, for any harm to others, and for what X charges you. Don't use it to harass, expose, threaten or publicly accuse anyone. Its creator takes no part in your use, doesn't know about it and doesn't endorse it.

These are real people's profiles, and a suspicion isn't proof. This is an independent project, not related to X, offered as is and without warranty. It runs on your own computer: whoever publishes this code doesn't see your requests, data or keys. X's rules restrict investigating its users and identifying bots without its written permission.

The code is under the [MIT license](LICENSE). If SnakeHeads or its idea inspires something of yours, even written from scratch, a mention of the project, with a link to this repository, and of Sorey García, who had the original idea, is appreciated.

---

# Detalles técnicos

Nada de esto hace falta para usar la app.

## Consultas y gasto

- Cada consulta sale de un clic. No hay nada automático ni reintentos. Si marcas varias opciones, salen solo esas, en orden.
- Una a la vez, con 3 segundos de pausa. De 1 a 50 perfiles por clic (empieza en 20).
- Antes de traer seguidores o seguidos ves cuántos perfiles se piden y el costo aproximado. La app para antes de pasar tu tope de la sesión (empieza en 2 USD).
- El precio aproximado es de 0,01 USD por perfil y 0,005 por tuit, lista o conteo (revisado el 1 de enero de 2027; [precios de hoy en X](https://docs.x.com/x-api/getting-started/pricing)). X puede cambiarlo; se edita en “Límites y conexión”. El gasto real es el que muestra X.
- Si X pide esperar, la app para y te dice a qué hora puedes seguir.

## Por qué no es una página web normal

X no acepta consultas hechas directamente desde una página web: el navegador las bloquea. Hace falta un programa que las envíe. Aquí es el pequeño servidor de tu propio computador, y así tus claves no pasan por el servidor de nadie más.

## Privacidad

- El servidor local solo escucha en tu computador (127.0.0.1), solo reenvía unos pocos tipos de consulta de lectura a X y no guarda ni registra nada.
- El navegador solo recuerda el idioma y el tema. El proyecto vive en memoria hasta que lo guardas.
- Las fotos se cargan desde los servidores de imágenes de X. Puedes apagarlas junto al zoom.

## El archivo del proyecto

Se guarda donde elijas, como `nombre.snakeheads.json`.

- **Sin claves** (recomendado, y lo único adecuado para compartir): perfiles y notas quedan legibles.
- **Con tus claves cifradas**: solo para ti.
- **Todo cifrado**: también perfiles, conexiones y notas.

El cifrado usa AES-GCM con una clave derivada de tu contraseña (PBKDF2-SHA-256, 600.000 iteraciones). La contraseña no se guarda: si la olvidas, no se puede recuperar lo que protege.

Guarda los proyectos fuera de esta carpeta. Si compartes uno, hazlo a mano y con personas concretas, y borra los perfiles que X elimine.

## Development

`PORT=5858 npm start` uses another port. `npm test` runs the tests (invented profiles only, nothing is sent to X). The pictures in `docs/` only show the invented example; never add one with real profiles. `npm run build` checks types and builds into `dist/`.
