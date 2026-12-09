# DentaRed

Landing de DentaRed (12 clínicas dentales conectadas) para la Evaluación 2 de INFO8002 · Computación en la Nube (UTEM).

- **Producción:** https://dthcfjh07yeo1.cloudfront.net (HTTPS, CloudFront). La versión desplegada (hash corto del commit) aparece en el footer y en la etiqueta `<meta name="app-version">`.
- **Stack:** React + Vite (Node 24), imagen Docker con nginx sin privilegios, GitHub Actions y AWS (S3 privado + CloudFront).

## Cómo ejecutar

### Con Docker (un solo comando)

```bash
docker compose up --build
```

Abre http://localhost:8080. El footer muestra `local-dev` porque en local no se pasa una versión.

Comprobaciones de la imagen:

```bash
docker images dentared-web                      # tamaño: menos de 50 MB
docker run --rm --entrypoint id dentared-web    # usuario: uid=101 (no root)
```

### Con Node (desarrollo)

Requiere Node 24 (está fijado en `.nvmrc`).

```bash
npm ci            # instala exactamente lo del package-lock.json
npm run dev       # servidor de desarrollo en http://localhost:5173
npm run lint      # ESLint
npm test          # Vitest (3 pruebas)
npm run build     # archivos estáticos en dist/
```

Antes de pedir revisión de un PR, corre lo mismo que el CI: `npm ci && npm run lint && npm test`.

## Pipeline

```mermaid
flowchart LR
    F[Rama feature/*] -- PR --> CI
    subgraph CI [CI · en cada pull request]
        Q[job calidad<br/>npm ci · ESLint · Vitest · npm audit]
        K[job docker<br/>docker build · Trivy]
    end
    CI -- "checks en verde<br/>+ 1 aprobación" --> M[merge en main]
    M --> CD[CD · environment production<br/>imagen → archivos → OIDC → S3 → CloudFront]
    CD --> V[verificación con curl<br/>meta app-version] --> P((Producción HTTPS))
```

### CI (en cada pull request hacia `main`)

| Job | Archivo | Pasos | Bloquea el merge si… |
|---|---|---|---|
| `calidad` | `.github/workflows/ci.yml` | `npm ci` → `npm run lint` (ESLint) → `npm test` (Vitest, 3 pruebas) → `npm audit --audit-level=high` | el lockfile no calza, hay errores de lint, falla una prueba o hay vulnerabilidades altas o críticas |
| `docker` | `.github/workflows/docker.yml` | `docker build` → `trivy image` (HIGH y CRITICAL) | el Dockerfile no construye. Trivy solo informa (`--exit-code 0`) |

Las pruebas (`src/App.test.jsx`) verifican que se muestra la marca DentaRed, que hay al menos 3 servicios y que el footer muestra la versión que llega en `VITE_APP_VERSION`.

### CD (al hacer merge en `main`)

Corre en `.github/workflows/cd.yml` dentro del environment `production` (restringido solo a `main`):

1. **Build único de artefacto:** construye la imagen Docker pasando `VITE_APP_VERSION` = hash corto del commit (`GITHUB_SHA`).
2. **Extracción desde la imagen:** ejecuta `docker create` + `docker cp` para extraer `/usr/share/nginx/html`. Así se publica exactamente lo mismo que probó el CI (un solo artefacto por versión).
3. **Autenticación OIDC:** solicita credenciales temporales al rol IAM en `us-east-2` mediante GitHub OIDC, sin access keys guardadas.
4. **Publicación en S3:** sincroniza `assets/` (con hash en el nombre) con `Cache-Control: public,max-age=31536000,immutable`, y sube `index.html` con `Cache-Control: no-cache`.
5. **Invalidación en CloudFront:** invalida `/*` para servir la versión nueva de inmediato.
6. **Verificación posterior:** ejecuta `curl -fsS` contra `PROD_URL` (hasta 20 intentos cada 15 s) buscando `content="<hash>"` en `<meta name="app-version">`. Si no aparece tras 5 minutos, el workflow falla en rojo.

También admite ejecución manual (`workflow_dispatch`) para re-desplegar `main` sin crear un commit nuevo, además de **Re-run jobs** en GitHub Actions.

### Tiempos medidos

| Etapa | Workflow / Job | Duración medida | Referencia |
|---|---|---|---|
| CI | `ci.yml` · `calidad` | 19 s | PR #8 (`55f1105`) |
| CI | `docker.yml` · `docker` | 28 s (en paralelo con `calidad`) | PR #8 (`55f1105`) |
| CD | `cd.yml` · `deploy` | 36 s (primer deploy real) / 24 s | `43a8623` / `bbbb075` |
| **Total CI + CD** | **Flujo completo** | **≈ 1 min** (meta: < 5 min) | Sin incluir tiempo de aprobación humana |

## Estructura del repositorio

```text
.
├── .github/workflows/
│   ├── cd.yml              # Despliegue continuo a S3 + CloudFront (merge en main)
│   ├── ci.yml              # Job calidad (npm ci, lint, pruebas, npm audit)
│   └── docker.yml          # Job docker (build de imagen + Trivy informativo)
├── infra/                  # Políticas IAM (OIDC, permisos, bucket) y guía AWS
├── public/                 # Recursos públicos estáticos
├── src/
│   ├── components/         # Header, Hero, Servicios, Contacto, Footer
│   ├── App.jsx
│   └── App.test.jsx        # Pruebas unitarias (Vitest + Testing Library)
├── .dockerignore
├── .nvmrc                  # Node 24
├── compose.yaml
├── Dockerfile              # Multi-stage (Node builder + nginx unprivileged)
├── eslint.config.js
├── index.html              # Incluye <meta name="app-version">
├── package.json
└── vite.config.js
```

## Reglas del repositorio

- **Ruleset `proteger-main`** sobre `main`: PR obligatorio con 1 aprobación, se descartan las aprobaciones viejas al subir commits nuevos, checks requeridos `calidad` y `docker`, sin force push ni borrado. La lista de bypass está vacía: ni el dueño del repo puede saltársela.
- **Flujo de ramas:** ramas `feature/*` creadas desde `main` → PR → checks `calidad` y `docker` en verde + 1 aprobación de otro integrante → merge en `main` → CD automático.
- Se trabaja en ramas `feature/<tema>` creadas desde `main`. El autor de un PR nunca lo aprueba.
- **Secret Scanning y Push Protection** activos. No hay claves en el código: AWS se usa con OIDC y los datos del despliegue están en los Secrets del environment `production` (`AWS_ROLE_ARN`, `S3_BUCKET`, `CF_DISTRIBUTION_ID`) y en la variable `PROD_URL`.

## Arquitectura y costos

```mermaid
flowchart LR
    A[GitHub Actions<br/>CD en main] -- "OIDC (sin access keys)" --> B[Rol IAM<br/>mínimo privilegio]
    B -- "s3 sync" --> C[(S3 privado<br/>us-east-2)]
    B -- "invalidación" --> D[CloudFront<br/>HTTPS]
    C -- "Origin Access Control" --> D
    D --> E((Usuario))
```

**Flujo:** PR → CI → merge a `main` → CD → S3 privado → CloudFront → usuario.

- **Región:** `us-east-2` (Ohio). La cuenta de AWS (modalidad "Proyectos") trabaja en una sola región; como CloudFront sirve el contenido desde ubicaciones cercanas al usuario, esto no afecta la velocidad en Chile ni el costo.
- **Servicios usados:**
  - **Amazon S3:** guarda los archivos estáticos. Es privado (Block all public access) y está cifrado con SSE-S3.
  - **Amazon CloudFront:** sirve la página por HTTPS y es el único que puede leer el bucket, gracias a Origin Access Control (OAC).
  - **IAM + OIDC:** GitHub Actions recibe credenciales temporales del rol `dentared-github-deploy`, que solo acepta el environment `production` de este repo, sin access keys guardadas. Las políticas están en `infra/`.
  - **AWS Budgets:** alerta de USD 5 mensual, con aviso al 80 %.
- **Costo estimado:** ≈ USD 0 al mes, cubierto por los créditos del plan gratuito de AWS. La alerta de Budgets avisa si algo se sale de lo esperado.
- **No usamos** servicios con costo fijo (WAF, NAT Gateway, Route 53).
- **Limpieza:** todo se elimina después de la evaluación. Los pasos están en [`infra/README.md`](infra/README.md#7-limpieza-jueves-10).

### Por qué la imagen Docker es el artefacto de producción

La imagen Docker (multi-stage, nginx sin privilegios) es la unidad que se construye, se prueba y se publica: la misma `Dockerfile` corre con `docker compose up --build` en local, en el job `docker` del CI y en el CD. En el CD no se vuelve a compilar fuera del contenedor: se construye la imagen de esa versión y se publican **exactamente los archivos que lleva dentro** (`docker create` + `docker cp` de `/usr/share/nginx/html`). Así lo que llega a producción es lo que se revisó en el pull request.

Esos archivos se sirven desde S3 privado detrás de CloudFront en lugar de mantener el contenedor encendido (ECS Fargate, App Runner o EC2) porque la landing es estática: CloudFront entrega HTTPS administrado y caché en el borde con costo ≈ USD 0, mientras que un contenedor siempre encendido tiene costo fijo y necesita además un balanceador o una IP pública para el HTTPS. Si la landing pasara a tener lógica de servidor, la misma imagen podría correr en ECS Fargate detrás de la misma distribución de CloudFront.

> **Estado:** S3, CloudFront (OAC + HTTPS), Budgets, el proveedor OIDC y el rol IAM están operativos. El environment `production` (solo `main`) tiene los Secrets `AWS_ROLE_ARN`, `S3_BUCKET` y `CF_DISTRIBUTION_ID` y la variable `PROD_URL`. El CD está operativo: primer deploy real en `43a8623` y versión vigente visible en el footer.

## Equipo

- **P1 · Elias Necul** (`eneculb`): repositorio, ruleset de `main` (PR obligatorio, 1 aprobación, checks requeridos, sin bypass), Secret Scanning y Push Protection, environment `production` con sus Secrets, y landing React + Vite con la versión en el footer y en la etiqueta `meta`.
- **P2 · Isaac Andrade** (`Isaac-Andrade970`): imagen Docker multi-stage (Node compila, nginx sin privilegios sirve con el usuario 101 en el puerto 8080), `.dockerignore`, `compose.yaml` y job `docker` del CI con build y escaneo Trivy.
- **P3 · Bastian González** (`Bvvvstian98`): calidad e integración continua: ESLint, 3 pruebas con Vitest y Testing Library, y job `calidad` del CI (`npm ci`, lint, pruebas y `npm audit`).
- **P4 · Benjamin Delgado** (`benyiyiiyi`): infraestructura AWS: bucket S3 privado, CloudFront con OAC y HTTPS, acceso a AWS desde GitHub por OIDC con un rol de mínimo privilegio, datos del environment `production` y control de costos con AWS Budgets.
- **P5 · Favio Muñoz** (`icyfavvi`): despliegue continuo (`cd.yml`: imagen → S3 → CloudFront con OIDC y verificación con `curl`), medición de tiempos, Plan B y README.

## Plan B (demo)

En caso de contingencia durante la presentación en vivo, el último run exitoso del CD queda registrado aquí:

- **Último run exitoso de CD:** https://github.com/eneculb/DentaRed/actions/runs/48200715385 (commit `571145d`, merge del PR #12: imagen con `apk upgrade`)
- **Historial de despliegues:** https://github.com/eneculb/DentaRed/actions/workflows/cd.yml

> Es el run del último merge que cambió la landing o el pipeline. Los merges posteriores solo tocan documentación; sus runs también quedan en el historial.

## Uso de IA

Se utilizaron asistentes de IA (Claude y Gemini en Antigravity) como apoyo para redactar documentación y revisar workflows. Todo cambio fue revisado, probado y aprobado por integrantes del equipo mediante pull requests.

En el computador de P1, Claude Code además operó GitHub con la sesión de ese integrante (configuración del ruleset y del environment `production`, carga de sus Secrets, revisión y merge de PRs), siempre con su autorización explícita. Ningún secreto, token ni clave quedó en el repositorio: AWS se usa con OIDC y los datos del despliegue están solo en GitHub Secrets.
