# Secure Task Manager — Guía Técnica Completa (Flutter + Node.js + Prisma + PostgreSQL)

Aplicación **Full-Stack** de gestión de tareas con registro, inicio de sesión, rotación de *refresh tokens*, detección de reúso, cierre de sesión (`logout` y `logout-all`) y CRUD de tareas con aislamiento estricto por usuario.

---

## 1. Arquitectura general

El proyecto está dividido en dos aplicaciones independientes dentro del mismo repositorio:

```text
Usuario
  └─▶ Flutter (mobile/)
        ├─ UI: LoginPage / TaskPage / TaskListView (loading, empty, error, datos)
        ├─ Estado: Riverpod (AuthStateNotifier, TaskController)
        ├─ Repositorios: AuthRepository, TaskRepository
        └─ Red y almacenamiento: ApiClient (single-flight refresh) + TokenStore (flutter_secure_storage)
              │
              │  HTTP/JSON (/api/v1, Bearer JWT)
              ▼
      Node.js + Express (backend/)
        ├─ Seguridad global: Helmet, CORS allowlist, límite JSON 20kb, Pino (redacción de secretos)
        ├─ Rutas + Validación Zod (body, query, params) + Rate Limiting (/auth/*)
        ├─ Middleware JWT (requireAuth -> req.user.id)
        ├─ Controllers (parseo HTTP)
        ├─ Services (reglas de negocio y transacciones de tokens)
        └─ Repositories (Prisma Client -> consultas filtradas siempre por ownerId)
              │
              ▼
      PostgreSQL 17 local (base de datos: task_manager)
```

> **Principio clave de seguridad:** La API **nunca confía en la entrada del cliente ni en un `ownerId` enviado por Flutter**. La identidad autenticada siempre sale del *access token* JWT verificado por `requireAuth`, y toda lectura, edición o eliminación de tareas filtra simultáneamente por `id` y `ownerId`.

---

## 2. Estructura del proyecto

```text
Full-stack/
├── README.md                              # Esta documentación técnica
├── backend/
│   ├── .env                               # Variables locales (ignorado por Git)
│   ├── .env.example                       # Plantilla segura sin secretos reales
│   ├── .gitignore                         # Ignora node_modules/, .env y coverage/
│   ├── compose.yaml                       # Opcional: PostgreSQL 16 vía Docker Compose
│   ├── jest.config.js                     # Configuración de Jest con setup de pruebas
│   ├── openapi.yaml                       # Contrato OpenAPI 3.0.3 de todos los endpoints
│   ├── package.json                       # Dependencias y scripts (dev, start, test, db:*)
│   ├── prisma/
│   │   ├── schema.prisma                  # Modelos User, Task y RefreshToken
│   │   ├── migrations/                    # Migración inicial aplicada a PostgreSQL 17
│   │   └── setup_local_postgres.sql       # Script SQL auxiliar para psql
│   ├── src/
│   │   ├── config.js                      # Validación estricta de variables de entorno con Zod
│   │   ├── app.js                         # Configuración Express, Helmet, CORS, Pino y rutas
│   │   ├── server.js                      # Arranque HTTP y apagado ordenado (SIGINT/SIGTERM)
│   │   ├── schemas/
│   │   │   ├── auth.schema.js             # Validación de registro, login y refreshToken
│   │   │   └── task.schema.js             # Validación de tareas, paginación y parámetro taskId
│   │   ├── middleware/
│   │   │   ├── auth.middleware.js         # Verifica JWT HS256 (issuer, audience, type='access')
│   │   │   ├── validate.middleware.js     # Aplica esquemas Zod y regresa errores 400 seguros
│   │   │   └── error.middleware.js        # Manejador centralizado (sin stack traces ni SQL)
│   │   ├── utils/
│   │   │   └── tokens.js                  # createAccessToken, createRefreshToken, hashToken (SHA-256)
│   │   ├── repositories/
│   │   │   ├── prisma.client.js           # PrismaClient real o adaptador en memoria en tests
│   │   │   ├── user.repository.js         # Operaciones de usuarios
│   │   │   ├── task.repository.js         # CRUD filtrado siempre por ownerId
│   │   │   └── refresh-token.repository.js# Creación y revocación de tokens y familias
│   │   ├── services/
│   │   │   ├── auth.service.js            # Registro, login, rotación transaccional, reúso y logout
│   │   │   └── task.service.js            # Lógica de negocio de tareas (404 si no es dueño)
│   │   ├── controllers/
│   │   │   ├── auth.controller.js         # Controladores HTTP de autenticación
│   │   │   └── task.controller.js         # Controladores HTTP de tareas
│   │   └── routes/
│   │       ├── auth.routes.js             # /api/v1/auth/* con rate limiting
│   │       └── task.routes.js             # /api/v1/tasks/* protegidas con requireAuth
│   └── tests/
│       ├── setup.js                       # Variables de prueba aisladas
│       ├── health.test.js                 # Prueba de GET /health
│       ├── auth.lifecycle.test.js         # Rotación, reúso, logout, logout-all, 409 y 401
│       └── tasks.security.test.js         # 401, validación Zod, paginación y aislamiento A vs B
└── mobile/
    ├── serve_web.mjs                      # Servidor HTTP ligero (~15 MB RAM) para build/web
    ├── build/web/                         # Compilación web lista con CanvasKit local (offline)
    ├── lib/
    │   ├── main.dart                      # ProviderScope y navegación según estado de sesión
    │   ├── core/
    │   │   ├── config/app_config.dart     # API_BASE_URL vía --dart-define
    │   │   ├── storage/token_store.dart   # Lectura/escritura/limpieza en flutter_secure_storage
    │   │   ├── network/api_client.dart    # Cliente HTTP con refresh single-flight ante 401
    │   │   └── providers.dart             # Inyección de dependencias con Riverpod 3
    │   └── features/
    │       ├── auth/
    │       │   ├── data/auth_repository.dart       # login, register y logout (limpia storage en finally)
    │       │   └── presentation/login_page.dart    # Formulario de inicio de sesión y registro
    │       └── tasks/
    │           ├── domain/task.dart                # Modelo Task (toWriteJson nunca envía ownerId)
    │           ├── data/task_repository.dart       # list, create, update, setCompleted y delete
    │           └── presentation/
    │               ├── task_controller.dart        # Estado y acciones fuera del widget (Notifier)
    │               ├── task_list_view.dart         # Estados: loading, empty, error (Retry) y lista
    │               └── task_page.dart              # Pantalla principal, diálogos y logout en AppBar
    └── test/
        ├── api_client_test.dart           # MockClient: 401 -> 1 refresh + 1 reintento, errores seguros
        ├── task_list_view_test.dart       # Pruebas de widget de los 4 estados y callbacks
        └── task_repository_test.dart      # Serialización sin ownerId, CRUD y logout offline
```

---

## 3. Configuración de PostgreSQL 17 local con pgAdmin 4 (sin Docker)

Se configuró el proyecto directamente contra **PostgreSQL Server 17** instalado de forma nativa en Windows (puerto `5432`), evitando Docker Desktop.

### Paso 1: Crear el rol y la base de datos en pgAdmin 4
En **pgAdmin 4**, abriendo un **Query Tool** (sobre la base `postgres`), se ejecutaron dos sentencias por separado:

1. Crear el usuario técnico `app_user` con permiso **`CREATEDB`** *(este permiso es indispensable para que `npx prisma migrate dev` pueda crear su base temporal o shadow database y validar migraciones)*:
   ```sql
   CREATE ROLE app_user LOGIN PASSWORD 'local_dev_only_change_me' CREATEDB;
   ```
2. Crear la base de datos `task_manager` asignando a `app_user` como propietario:
   ```sql
   CREATE DATABASE task_manager OWNER app_user;
   ```

### Paso 2: Variables de entorno (`backend/.env`)
El archivo `backend/src/config.js` valida al iniciar, con **Zod**, que todas las variables obligatorias existan y que los secretos JWT tengan al menos **32 caracteres**:

```env
NODE_ENV=development
PORT=3000
DATABASE_URL=postgresql://app_user:local_dev_only_change_me@localhost:5432/task_manager
JWT_ACCESS_SECRET=<secreto_aleatorio_de_al_menos_32_caracteres>
JWT_REFRESH_SECRET=<otro_secreto_aleatorio_de_al_menos_32_caracteres>
CORS_ORIGINS=http://localhost:3000,http://localhost:8080,http://127.0.0.1:3000,http://127.0.0.1:8080
```

- `backend/.env` está incluido en `backend/.gitignore` para que jamás se suban secretos a Git.
- `backend/.env.example` conserva únicamente valores de plantilla.

### Paso 3: Esquema de Prisma y migración
En `backend/prisma/schema.prisma` (usando **Prisma 6**, compatible directamente con `url = env("DATABASE_URL")`) se definieron 3 tablas:
- **`User`**: `id` (`cuid`), `email` (único), `passwordHash` (hash bcrypt, nunca texto plano).
- **`Task`**: `id`, `ownerId` (clave foránea a `User` con `onDelete: Cascade`), `title`, `description`, `completed`, e índice compuesto `@@index([ownerId, createdAt])`.
- **`RefreshToken`**: `id`, `userId`, `tokenHash` (SHA-256 único), `familyId`, `expiresAt`, `revokedAt`, `replacedById`, e índices por `userId` y `familyId`.

Comandos ejecutados para sincronizar PostgreSQL y generar el cliente:
```powershell
cd C:\Users\gerar\OneDrive\Desktop\10mo\Tacho\Full-stack\backend
npx prisma migrate dev --name init
npx prisma generate
```

*(Si en otro equipo se desea usar Docker, `backend/compose.yaml` quedó listo como opción alternativa.)*

---

## 4. Detalles técnicos del Backend (`backend/`)

### Autenticación y seguridad de tokens
1. **Hash de contraseñas (`bcryptjs`):** En desarrollo/producción usa factor de costo `12` (`4` en pruebas para rapidez). En `login()`, si el correo no existe, compara contra un `DUMMY_PASSWORD_HASH` y devuelve siempre el mismo error genérico (`"Invalid email or password."`) para dificultar la enumeración de cuentas.
2. **Access Token (JWT `HS256`):** Vive solo **10 minutos** (`expiresIn: '10m'`), valida estrictamente `algorithms: ['HS256']`, `issuer: 'task-manager-api'` y `audience: 'task-manager-client'`, y solo lleva `{ sub: userId, type: 'access' }` (sin contraseñas ni datos personales).
3. **Refresh Token opaco + rotación + detección de reúso:**
   - Se genera con 48 bytes aleatorios (`crypto.randomBytes(48).toString('base64url')`).
   - En PostgreSQL **solo se guarda su hash SHA-256** (`hashToken`).
   - Al llamar a `POST /api/v1/auth/refresh`, dentro de una transacción (`prisma.$transaction`), el servidor revoca el token actual (`revokedAt = new Date()`) y emite un nuevo par dentro de la misma familia (`familyId`).
   - **Detección de reúso:** si llega un *refresh token* que ya tiene `revokedAt` asignado (por robo o reenvío), se revoca inmediatamente **toda la familia** (`revokeFamily`) y se responde `401`.
4. **Logout y Logout-all:**
   - `POST /api/v1/auth/logout` revoca toda la familia del *refresh token* enviado y devuelve `204`.
   - `POST /api/v1/auth/logout-all` (protegido con `requireAuth`) revoca todos los *refresh tokens* activos del usuario en todas sus sesiones y devuelve `204`.

### Capas de defensa HTTP y validación
- **Zod (`validate.middleware.js`):** Valida `body` (registro: contraseña 12–128 caracteres; tarea: título 1–120 caracteres), `query` (`page >= 1`, `limit` entre 1 y 100) y `params` (`taskId` alfanumérico válido).
- **Helmet + límite de cuerpo:** Desactiva `x-powered-by`, añade cabeceras de seguridad HTTP y limita el JSON entrante a `20kb`.
- **CORS restrictivo:** Solo acepta los orígenes definidos en `CORS_ORIGINS` (los clientes nativos/CLI sin cabecera `Origin` se permiten, pero cualquier origen de navegador no listado recibe `403 CORS_FORBIDDEN`).
- **Rate limiting (`express-rate-limit`):** Protege `/register` y `/login` (10 req / 15 min) y `/refresh` y `/logout` (30 req / 15 min) contra fuerza bruta.
- **Logs redactados (`pino-http`):** Oculta automáticamente `authorization`, `cookie`, `password`, `refreshToken` y `token` de los registros.
- **Errores centralizados (`error.middleware.js`):** Cualquier fallo interno (`500`) devuelve únicamente `{ error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' } }` sin filtrar *stack traces* ni detalles de Prisma/SQL.

---

## 5. Detalles técnicos del Cliente Flutter (`mobile/`)

- **Configuración por entorno (`AppConfig`):** Usa `String.fromEnvironment('API_BASE_URL', defaultValue: 'http://10.0.2.2:3000/api/v1')`:
  - `10.0.2.2:3000` apunta a la PC anfitriona desde un emulador Android.
  - Para **Web (Chrome)** o **Windows** se pasa `--dart-define=API_BASE_URL=http://localhost:3000/api/v1`.
- **Almacenamiento seguro (`TokenStore`):** Guarda `access_token` y `refresh_token` mediante `flutter_secure_storage` y los borra al cerrar sesión o expirar.
- **Cliente HTTP (`ApiClient`):**
  - Adjunta `Authorization: Bearer <accessToken>` y fija un *timeout* de **15 segundos**.
  - **Refresco *single-flight* (`_refreshInFlight`):** Si varias peticiones paralelas reciben `401`, todas comparten una única llamada a `POST /auth/refresh` (evitando disparar falsos positivos de detección de reúso). Tras refrescar, reintenta la petición original **una sola vez**.
  - Si el refresco falla, limpia `TokenStore`, ejecuta `onSessionExpired` (regresando automáticamente a `LoginPage`) y lanza una `ApiException` con mensaje seguro que nunca expone tokens ni cuerpos crudos del servidor.
- **Estado con Riverpod (`providers.dart` y `task_controller.dart`):** Usa `NotifierProvider` (compatible con Riverpod 3.5) para mantener la lógica de estado fuera de los widgets.
- **Interfaz (`LoginPage`, `TaskPage`, `TaskListView`):** Maneja los 4 estados (*cargando*, *vacío*, *error con botón Retry* y *lista de tareas*), validación en formularios, edición, confirmación antes de eliminar y botón de *Log out* en el `AppBar`.

---

## 6. Cómo ejecutar el proyecto en Windows (modo ligero sin problemas de RAM)

### Por qué compilamos `build/web` en lugar de `flutter run -d chrome`
En equipos con 8 GB de RAM cuando hay programas pesados abiertos, `flutter run` en modo *debug* abre el compilador DDC + *dwds* + una segunda instancia de Chrome (>1.5 GB de RAM), lo que puede provocar `Exhausted heap space` / `Could not start thread DartWorker`.

Para resolverlo definitivamente:
1. Compilamos la versión optimizada de producción con CanvasKit empaquetado localmente (funciona incluso sin internet):
   ```powershell
   cd C:\Users\gerar\OneDrive\Desktop\10mo\Tacho\Full-stack\mobile
   flutter build web --no-web-resources-cdn --dart-define=API_BASE_URL=http://localhost:3000/api/v1
   ```
2. Creamos `mobile/serve_web.mjs`, un servidor estático ligero en Node.js (~15 MB de RAM) que sirve `mobile/build/web` en `http://localhost:8080` (origen autorizado en `CORS_ORIGINS`).

### Arranque diario (2 terminales)

**Terminal 1 — Levantar la API conectada a PostgreSQL 17:**
```powershell
cd C:\Users\gerar\OneDrive\Desktop\10mo\Tacho\Full-stack\backend
npm run dev
```
*(Verifica que responda en `http://localhost:3000/health` con `{"status":"ok"}`.)*

**Terminal 2 — Servir la app Flutter Web:**
```powershell
cd C:\Users\gerar\OneDrive\Desktop\10mo\Tacho\Full-stack\mobile
node serve_web.mjs
```

**Navegador:**
Abre exactamente **`http://localhost:8080`** *(si modificas el código Dart, vuelve a correr el comando `flutter build web ...` de arriba o usa `flutter run -d windows --dart-define=API_BASE_URL=http://localhost:3000/api/v1` para desarrollo nativo)*.

---

## 7. Pruebas automatizadas e inspección en pgAdmin 4

### Ejecutar pruebas del Backend (9 de 9 en verde)
```powershell
cd C:\Users\gerar\OneDrive\Desktop\10mo\Tacho\Full-stack\backend
npm test
```
- `tests/setup.js` activa `USE_IN_MEMORY_DB=true` para que las pruebas corran aisladas sin borrar ni contaminar tus datos reales en PostgreSQL.
- Valida: `GET /health`, rotación de *refresh tokens*, detección de reúso con revocación de familia, `logout`, `logout-all`, registro duplicado (`409`), credenciales inválidas (`401` genérico), protección `401` sin token, validación Zod/paginación/IDs y aislamiento de propiedad entre Usuario A y Usuario B.

### Ejecutar pruebas y análisis del Cliente Flutter (11 de 11 en verde, 0 issues)
```powershell
cd C:\Users\gerar\OneDrive\Desktop\10mo\Tacho\Full-stack\mobile
flutter test
flutter analyze
```
- Valida: `401` → 1 refresco + 1 reintento con `MockClient`, limpieza de tokens y `onSessionExpired` si falla el refresh, excepciones seguras sin tokens ni cuerpos crudos, *timeout*, `Task.toWriteJson` sin `ownerId`, `AuthRepository.logout` resiliente sin conexión y los 4 estados de `TaskListView`.

### Consultas seguras para inspeccionar PostgreSQL en pgAdmin 4
Abre un **Query Tool** sobre `task_manager` (deliberadamente se excluye `passwordHash` y `tokenHash`):
```sql
SELECT id, email, "createdAt" FROM "User" ORDER BY "createdAt" DESC;
SELECT id, title, description, completed, "ownerId" FROM "Task" ORDER BY "createdAt" DESC;
SELECT id, "userId", "familyId", "revokedAt", "expiresAt" FROM "RefreshToken" ORDER BY "createdAt" DESC;
```

---

## 8. Verificación de la Sección 19a y preguntas de reflexión

| Prueba | Código esperado | Resultado obtenido (`auth.lifecycle.test.js`) | ¿Pasa? |
| :--- | :---: | :--- | :---: |
| Refresh con token válido | `200` | `200` (el nuevo *refresh token* es distinto al anterior) | ✅ Sí |
| Refresh con token anterior ya rotado | `401` | `401` (se detecta reúso y se revoca toda la familia) | ✅ Sí |
| Refresh con el token más reciente tras un reúso | `401` | `401` (familia completa invalidada) | ✅ Sí |
| Refresh después de `logout` | `401` | `401` (tras `204` en `/api/v1/auth/logout`) | ✅ Sí |
| Refresh después de `logout-all` | `401` | `401` en todas las sesiones (tras `204` en `/api/v1/auth/logout-all`) | ✅ Sí |

### Preguntas de reflexión
1. **¿Por qué rotar los *refresh tokens*?** Reduce la vida útil de un token robado a un solo uso y permite al servidor detectar compromisos cuando el cliente legítimo o el atacante intenta reutilizar un token previamente rotado.
2. **¿Qué pasaría si el servidor guardara los *refresh tokens* en texto plano?** Ante una filtración de la base de datos o de un respaldo, cualquier atacante podría usar esos tokens directamente contra `/auth/refresh` para generar *access tokens* válidos de todos los usuarios. Guardar solo el hash SHA-256 vuelve inútiles las filas filtradas.
3. **¿Por qué el reúso revoca toda la familia de tokens?** Porque cuando un token ya rotado vuelve a presentarse, el servidor no puede distinguir si el atacante posee el token viejo o el nuevo; revocar toda la familia obliga a reautenticarse limpiamente y corta el acceso del atacante.
4. **¿Cuál es el compromiso (*trade-off*) si un cliente legítimo reintenta un *refresh* tras un *timeout* de red?** Si el servidor alcanzó a rotar el token antes de que se perdiera la respuesta, reenviar el token anterior disparará la detección de reúso y cerrará la sesión del usuario. Por eso `ApiClient` implementa *single-flight* (`_refreshInFlight`) y nunca reintenta automáticamente la petición `/auth/refresh`.
