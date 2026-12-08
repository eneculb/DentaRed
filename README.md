# DentaRed

Landing de DentaRed (12 clínicas dentales conectadas) para la Evaluación 2 de INFO8002 · Computación en la Nube (UTEM).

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

> **Estado:** S3, CloudFront (OAC + HTTPS) y Budgets están operativos. El proveedor OIDC y el rol IAM están pendientes: la cuenta no permite crear proveedores de identidad sin activar sus características avanzadas. Mientras no estén creados, el CD no puede entrar a AWS.

## Equipo

- **P1 · Elias Necul** (`eneculb`): repositorio, ruleset de `main` (PR obligatorio, 1 aprobación, checks requeridos, sin bypass), Secret Scanning y Push Protection, y landing React + Vite con la versión en el footer y en la etiqueta `meta`.
- **P4 · Benjamin Delgado** (`benyiyiiyi`): infraestructura AWS: bucket S3 privado, CloudFront con OAC y HTTPS, acceso a AWS desde GitHub por OIDC con un rol de mínimo privilegio, environment `production` y control de costos con AWS Budgets.
