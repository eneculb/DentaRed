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
    M --> CD[CD · environment production<br/>imagen → S3 → CloudFront]
    CD --> P((Producción HTTPS))
```

### CI (en cada pull request hacia `main`)

| Job | Archivo | Pasos | Bloquea el merge si… |
|---|---|---|---|
| `calidad` | `.github/workflows/ci.yml` | `npm ci` → `npm run lint` (ESLint) → `npm test` (Vitest, 3 pruebas) → `npm audit --audit-level=high` | el lockfile no calza, hay errores de lint, falla una prueba o hay vulnerabilidades altas o críticas |
| `docker` | `.github/workflows/docker.yml` | `docker build` → `trivy image` (HIGH y CRITICAL) | el Dockerfile no construye. Trivy solo informa (`--exit-code 0`) |

Las pruebas (`src/App.test.jsx`) verifican que se muestra la marca DentaRed, que hay al menos 3 servicios y que el footer muestra la versión que llega en `VITE_APP_VERSION`.

### CD (al hacer merge en `main`)

Corre en el environment `production` (solo la rama `main` puede usarlo): construye la imagen con `VITE_APP_VERSION` = hash corto del commit, extrae de ella los archivos de `/usr/share/nginx/html`, entra a AWS por OIDC (sin access keys), publica en S3, invalida la caché de CloudFront y verifica con `curl` que la versión nueva aparece en la URL de producción.

## Reglas del repositorio

- **Ruleset `proteger-main`** sobre `main`: PR obligatorio con 1 aprobación, se descartan las aprobaciones viejas al subir commits nuevos, checks requeridos `calidad` y `docker`, sin force push ni borrado. La lista de bypass está vacía: ni el dueño del repo puede saltársela.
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
  - **IAM + OIDC (pendiente):** el diseño es que GitHub Actions reciba credenciales temporales de un rol que solo acepte el environment `production` de este repo, sin access keys guardadas. Las políticas ya están en `infra/`, pero el proveedor OIDC no se pudo crear porque la cuenta requiere activar las características avanzadas.
  - **AWS Budgets:** alerta de USD 5 mensual, con aviso al 80 %.
- **Costo estimado:** ≈ USD 0 al mes, cubierto por los créditos del plan gratuito de AWS. La alerta de Budgets avisa si algo se sale de lo esperado.
- **No usamos** servicios con costo fijo (WAF, NAT Gateway, Route 53).
- **Limpieza:** todo se elimina después de la evaluación. Los pasos están en [`infra/README.md`](infra/README.md#7-limpieza-jueves-10).

> **Estado:** S3, CloudFront (OAC + HTTPS) y Budgets están operativos. El environment `production` ya existe en GitHub (solo `main`) con los Secrets `S3_BUCKET` y `CF_DISTRIBUTION_ID` y la variable `PROD_URL`. El proveedor OIDC y el rol IAM están pendientes: la cuenta no permite crear proveedores de identidad sin activar sus características avanzadas. Mientras no estén creados falta el Secret `AWS_ROLE_ARN` y el CD no puede entrar a AWS.

## Equipo

- **P1 · Elias Necul** (`eneculb`): repositorio, ruleset de `main` (PR obligatorio, 1 aprobación, checks requeridos, sin bypass), Secret Scanning y Push Protection, environment `production` con sus Secrets, y landing React + Vite con la versión en el footer y en la etiqueta `meta`.
- **P2 · Isaac Andrade** (`Isaac-Andrade970`): imagen Docker multi-stage (Node compila, nginx sin privilegios sirve con el usuario 101 en el puerto 8080), `.dockerignore`, `compose.yaml` y job `docker` del CI con build y escaneo Trivy.
- **P3**: calidad e integración continua: ESLint, 3 pruebas con Vitest y Testing Library, y job `calidad` del CI (`npm ci`, lint, pruebas y `npm audit`).
- **P4 · Benjamin Delgado** (`benyiyiiyi`): infraestructura AWS: bucket S3 privado, CloudFront con OAC y HTTPS, acceso a AWS desde GitHub por OIDC con un rol de mínimo privilegio, datos del environment `production` y control de costos con AWS Budgets.
- **P5**: despliegue continuo (`cd.yml`) y documentación.
