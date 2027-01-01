# SnakeHeads

Mira a mano quién sigue a quién en X: un perfil, unos pocos seguidores por clic, y tus propias categorías y notas. La app solo muestra. No da puntajes ni dice quién es un bot.

*See by hand who follows whom on X: one profile, a few followers per click, and your own categories and notes. It only shows. It gives no scores and never says who is a bot. English instructions are [below](#english).*

> **Antes de usarla.** Son perfiles de personas reales y una sospecha no es una prueba. Cada persona usa sus propias claves de X y responde por el uso que le dé. Las [reglas de X](https://docs.x.com/developer-terms/policy) restringen investigar a sus usuarios e identificar bots sin su permiso escrito.

## Guía paso a paso (sin experiencia previa)

No necesitas saber programar. La primera vez toma unos minutos; después es abrir y usar.

### Lo que necesitas

- Un computador con Windows, Mac o Linux, e internet.
- Una cuenta de desarrollador de X, con tu propia app y créditos. **X cobra por cada perfil que traes** (cerca de 0,01 USD). Entra a [console.x.com](https://console.x.com) y pon ahí un límite de gasto antes de empezar.
- Las claves de tu app de X. Son como una contraseña: no las compartas ni las pegues en un chat.

### Cómo conseguir tus claves de X

Estos pasos también están en la pantalla de inicio de la app.

1. Entra a [console.x.com](https://console.x.com) con tu cuenta de X y acepta su acuerdo. Cuenta con la verdad para qué la vas a usar.
2. Pulsa **New App** o **Create App** y escribe su nombre, descripción y uso. **¿Ya tienes una antigua?** No crees otra: ábrela en **Apps**, entra a **Keys and tokens** y regenera las claves. Las anteriores dejan de servir.
3. Copia la **API Key** y su **Secret**: son la Consumer Key y su Secret. Si X solo te da un **Bearer Token**, también sirve. X las muestra una sola vez: guárdalas en un gestor de contraseñas.
4. Compra pocos créditos y pon un límite de gasto (**Spending limit**). Deja apagada la recarga automática (**Auto-recharge**) si no quieres cobros automáticos.

X puede cambiar sus pantallas; esta es su [guía oficial](https://docs.x.com/x-api/getting-started/getting-access).

### Solo la primera vez

**1. Instala Node.js.** Es el programa que hace funcionar la app.
Entra a [nodejs.org](https://nodejs.org), descarga la versión que dice **LTS**, ábrela y acepta todo como viene.

**2. Descarga SnakeHeads.**
En la página de este repositorio pulsa el botón verde **Code** y luego **Download ZIP**.

**3. Descomprime el archivo.**
- Windows: clic derecho sobre el archivo → **Extraer todo**.
- Mac: doble clic sobre el archivo.

Guarda la carpeta en un lugar que recuerdes, como Documentos. Ábrela hasta ver un archivo llamado `package.json`: esa es la carpeta correcta.

**4. Abre una terminal en esa carpeta.** Es una ventana donde se escriben órdenes.
- Windows: con la carpeta abierta, haz clic en la barra de arriba donde aparece la ruta, escribe `cmd` y pulsa Enter.
- Mac: abre la app **Terminal**, escribe `cd` y un espacio, arrastra la carpeta a esa ventana y pulsa Enter.

**5. Prepara la app.** Escribe esto y pulsa Enter:

```
npm install
```

Espera a que termine, hasta que puedas volver a escribir.

### Cada vez que quieras usarla

1. Abre una terminal en la carpeta, como en el paso 4.
2. Escribe esto y pulsa Enter:

   ```
   npm start
   ```

3. La app se abre sola en tu navegador. Si no se abre, escribe `http://127.0.0.1:5757` en la barra de direcciones.
4. **Deja la terminal abierta** mientras la usas: si la cierras, la app deja de traer perfiles.
5. Para terminar, guarda tu proyecto, vuelve a la terminal y pulsa `Ctrl+C` (también en Mac).

### Tu primer proyecto

1. Pulsa **ES** arriba para verla en español.
2. Pulsa **Proyecto nuevo**, escribe tus dos claves y pulsa **Conectar**.
3. Escribe el usuario por el que quieres empezar, por ejemplo `@usuario`, y pulsa **Traer perfil**.
4. Pulsa **Traer 20 seguidores**. La app te dice cuánto costaría y te pide confirmar.
5. Haz clic en cualquier perfil del mapa para ver sus datos, escribir notas o ponerle tus categorías. Un perfil puede tener varias: cada una da un color a su borde.
6. Pulsa **Guardar**. Nada se guarda solo: si cierras sin guardar, se pierde.

Cómo leer el mapa: cada flecha va de quien sigue hacia la persona seguida. Las líneas azules son seguidores del perfil del centro; las rosadas, cuentas que él sigue; las grises con dos flechas, quienes se siguen mutuamente. Las líneas naranjas son seguidores que también están conectados entre sí. Eso no prueba nada por sí solo.

### Si algo no funciona

| Qué ves | Qué hacer |
| --- | --- |
| `npm` no se reconoce, o `command not found` | Falta Node.js, o la terminal estaba abierta mientras lo instalabas. Cierra la terminal, abre otra y repite. |
| “La ejecución de scripts está deshabilitada” (Windows) | Estás en PowerShell. Usa `cmd`, como en el paso 4. |
| `package.json` no se encuentra, o `ENOENT` | La terminal está en otra carpeta. Repite el paso 4 en la carpeta que contiene `package.json`. |
| `tsc` o `vite` no se encuentra | Falta preparar la app: escribe `npm install`. |
| “Puede que SnakeHeads ya esté abierto” | Ya hay otra SnakeHeads abierta. Busca su terminal y ciérrala con `Ctrl+C`. |
| X no acepta las claves | Cópialas otra vez completas, sin espacios. Deben ser la Consumer Key y su Secret, o el Bearer Token en su propia casilla; no el Client ID ni el Access Token. |
| No quedan créditos | Agrega créditos en [console.x.com](https://console.x.com). |
| X pidió esperar | La app te dice a qué hora puedes seguir. No hay que hacer nada más. |
| Olvidaste la contraseña de un archivo | No se puede recuperar. Si solo protegía las claves, vuelve a escribirlas. |

Si pides ayuda, copia el mensaje que ves, pero **nunca envíes tus claves**.

### Para actualizarla

Si la descargaste como ZIP: descárgalo otra vez, descomprímelo en una carpeta nueva y repite `npm install`. Si usas Git (`git clone` la primera vez), basta con `git pull` en la carpeta; repite `npm install` solo si `npm start` dice que falta algo. Tus proyectos son archivos aparte y no cambian.

### Colores por seguidos y seguidores

En el mapa, un borde dorado con brillo marca las cuentas con 100 seguidores o más y al menos 10 veces más seguidores que seguidos. Un borde morado marca las que siguen a 100 o más y al menos 10 veces más de las que las siguen. Es una pista para mirar mejor, no dice si una cuenta es real o falsa. Se apaga en **Colores**, arriba a la derecha.

### Quiénes salen en el mapa

Para que no se llene, el mapa muestra solo a los que llaman la atención: los que brillan, los sugeridos, los destacados, los que tienen categoría o notas tuyas, las cuentas que consultaste y quienes las unen. Quien sigue a muchos pero no tiene seguidores o nunca ha publicado no sale solo por eso. **Ver todos**, en la barra de abajo, muestra al resto. **Ver lista de ocultos** abre una lista con ellos, con buscador, para curiosear: pulsa uno y vas a su perfil, sin costo. Nada se borra.

### Seguidores y seguidos

El panel tiene dos botones: **Traer seguidores** (quién lo sigue) y **Traer seguidos** (a quién sigue). Son dos listas distintas: cada una se pide y se paga aparte, con su propia fecha, y sigue donde quedó. Si alguien ya está en tu proyecto no se repite en el mapa, pero X puede cobrarlo otra vez al traer la otra lista.

Arriba del mapa, **Todos**, **Seguidores** y **Seguidos** eligen qué ver alrededor del perfil del centro. No cuesta nada: solo usa lo que ya trajiste. En los proyectos de antes, todo lo que trajiste son seguidores.

### Agregar un perfil a mano

Pulsa **+ Perfil…** arriba del mapa y escribe el usuario. Se agrega a tu proyecto sin cambiar el perfil principal, aunque quede suelto. Trae sus seguidores de a pocos: cuando algo lo una con el principal, el panel muestra el **Camino hasta** él. Agregarlo cuesta 1 perfil; si ya lo tenías, nada.

### Cuentas que nombra una biografía

En el panel, cada **@cuenta** que aparece en la biografía se puede pulsar. Si ya está en tu proyecto, vas a ella sin costo. Si no está, lleva un **+**: la app te dice el costo (1 perfil) y te pregunta antes de agregarla. Queda destacada y puede quedar suelta, porque nombrar a alguien no es seguirlo.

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

Todo está repartido en cuatro preguntas:

**Cuándo nacieron**
- **Fecha de creación** y **Día y hora** (UTC): las cuentas creadas por las mismas fechas quedan juntas.
- **Orden de llegada:** los seguidores de cada cuenta en el orden en que X los dio. Sirve para ver varias cuentas nuevas seguidas.

**Cómo se comportan**
- **Ritmo** y **Ritmo reciente:** publicaciones por día, desde siempre y entre las dos últimas fechas en que llegó de X.
- **Seguidos y seguidores**, **Publicaciones y likes** (sus reposts también cuentan), **Fotos y videos** y **Seguidores verificados.**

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

Los filtros están en dos menús. **Todas las cuentas** deja ver solo los seguidores (y los seguidos, si los trajiste) de una o varias de tus cuentas. **Filtros** separa por la relación entre seguidos y seguidores, por un mínimo de seguidores o solo los destacados. La estrella la pones tú; la app no destaca a nadie por su cuenta.

Arrastra sobre un gráfico para elegir un grupo (con Shift agregas más). El grupo sigue elegido en los otros gráficos y puedes ponerle categorías tuyas. La lista de abajo se ordena al pulsar cada título. Un patrón es una pista para mirar mejor, no una prueba, y los seguidores que trajiste no representan a todos.

## Consultas y gasto

- Cada consulta sale de un clic. No hay nada automático ni reintentos.
- Una a la vez, con 3 segundos de pausa. De 1 a 50 perfiles por clic (empieza en 20).
- Antes de traer seguidores o seguidos ves cuántos perfiles se piden y el costo aproximado. La app para antes de pasar tu tope de la sesión (empieza en 2 USD).
- El precio aproximado es de 0,01 USD por perfil (diciembre de 2026). X puede cambiarlo; se edita en “Límites y conexión”. El gasto real es el que muestra X.
- Si X pide esperar, la app para y te dice a qué hora puedes seguir.

### Para no pagar dos veces

- Cada consulta pide todos los datos públicos del perfil que X da por el mismo precio. Si un perfil vuelve a llegar con cambios, el panel muestra qué cambió entre las dos fechas.
- El mapa muestra bajo el nombre la fecha de cada perfil que consultaste, y un anillo en los que ya tienen seguidores consultados. El panel muestra la fecha y la hora de todos.
- “Traer más” sigue donde quedaste. Actualizar un perfil te dice primero de cuándo son los datos que ya tienes.
- Si empiezas un proyecto con alguien que ya está en el proyecto abierto, la app usa esos datos sin consultar a X.
- “Deshacer” nunca borra lo que trajiste de X. Solo se quita si lo eliminas tú.
- **Guarda después de consultar.** Lo que no guardas se pierde, y traerlo otra vez cuesta otra vez. Para seguir con alguien, abre su archivo en vez de empezar un proyecto nuevo.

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

---

## English

1. Install [Node.js](https://nodejs.org) (LTS, 22.12 or later).
2. Download this repository (**Code → Download ZIP**) and unzip it.
3. Open a terminal in that folder. The first time, run `npm install`.
4. Run `npm start`. It opens `http://127.0.0.1:5757`. Press `Ctrl+C` to stop.

You need the Consumer Key and Secret (or the Bearer Token) of your own X app, plus credits; the start screen explains how to get them. You type them in the app when you start a project, never in a file here. Every request comes from a click, one at a time, up to 50 followers, with the approximate cost shown first and a session cap. Nothing is stored in the browser except language and theme. Projects are saved where you choose: without keys (recommended), with your keys encrypted, or fully encrypted. A forgotten password can't be recovered.

These are real people's profiles, and a suspicion isn't proof. Each person answers for their own use; X's rules restrict investigating its users and identifying bots without its written permission.

## Development

`PORT=5858 npm start` uses another port. `npm test` runs the tests (invented profiles only, nothing is sent to X). `npm run build` checks types and builds into `dist/`.
