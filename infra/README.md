# infra/ · Infraestructura AWS de DentaRed

Este README explica cómo se crea, a mano y una sola vez, la infraestructura que usa el CD para publicar la landing de DentaRed.
Todo está en la región **us-east-2 (Ohio)** y los recursos llevan la etiqueta `proyecto=dentared`.

> **Nota sobre la región:** el instructivo pedía `sa-east-1`, pero la cuenta se creó con la nueva experiencia de AWS ("Proyectos"), que trabaja en una sola región (`us-east-2`) salvo que se activen las funciones avanzadas. Como CloudFront entrega el contenido desde ubicaciones cercanas al usuario, la región del bucket no afecta la velocidad para usuarios en Chile ni el costo.

> Los archivos JSON usan marcadores: `<CUENTA>` (ID de la cuenta AWS, 12 dígitos), `<BUCKET>`, y `<DIST_ID>`. El repositorio va escrito tal cual: el `sub` distingue mayúsculas. El repo tiene activado el *immutable subject* de GitHub, así que el token OIDC trae el `sub` con los IDs numéricos del dueño y del repo (`repo:eneculb@271840254/DentaRed@1483109683:environment:production`). La política acepta ese formato y también el simple (`repo:eneculb/DentaRed:environment:production`).
> **No reemplaces los marcadores en el repositorio.** Los valores reales solo se escriben en la consola de AWS y en los Secrets de GitHub.

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `trust-policy.json` | Política de confianza del rol: solo GitHub Actions del environment `production` de este repo puede asumirlo (OIDC). |
| `permissions-policy.json` | Permisos mínimos del rol: listar el bucket, subir/borrar objetos e invalidar la caché de CloudFront. |
| `bucket-policy.json` | Política del bucket: solo la distribución de CloudFront (vía OAC) puede leer los objetos. |

## 1. Cuenta y presupuesto

1. Activar **MFA**. En una cuenta de "Proyectos" se hace en el perfil de AWS Builder ID (Perfil → Administrar perfil → Seguridad → Registrar dispositivo), que es el equivalente al MFA de root.
2. **Billing → Budgets → Create budget** (Personalizar avanzado → Presupuesto de costos): presupuesto mensual de **USD 5**, con alerta al **80 % del costo real** enviada a los correos del grupo.

## 2. Bucket S3

1. **S3 → Create bucket** en `us-east-2`, con nombre `dentared-landing-<sufijo>`.
2. **Block all public access** activado.
3. Cifrado por defecto **SSE-S3**.
4. Agregar la etiqueta `proyecto=dentared`.

## 3. CloudFront

1. **CloudFront → Create distribution** con estos valores:
   - Origen: el bucket, con el **endpoint REST** (`<BUCKET>.s3.us-east-2.amazonaws.com`), no el endpoint de sitio web.
   - **Origin access control**: crear uno nuevo.
   - Viewer protocol policy: **Redirect HTTP to HTTPS**.
   - Cache policy: **CachingOptimized**.
   - Default root object: `index.html`.
   - **Sin WAF**, porque tiene un costo fijo. Si la consola ofrece planes de precio, elegir el gratuito.
2. Copiar la política de bucket que sugiere CloudFront (equivale a `bucket-policy.json`) y pegarla en **S3 → Permissions → Bucket policy**.
3. Subir un `index.html` de prueba y verificar que `https://dxxxx.cloudfront.net` responde.

## 4. OIDC y rol IAM

1. **IAM → Identity providers → Add provider → OpenID Connect**:
   - Provider URL: `https://token.actions.githubusercontent.com`
   - Audience: `sts.amazonaws.com`
2. **IAM → Roles → Create role → Web identity**, elegir ese proveedor y reemplazar la política de confianza por `trust-policy.json`, con los valores reales.
3. Agregar una política inline con el contenido de `permissions-policy.json`, también con los valores reales.
4. **Nunca crear access keys de IAM.**

### Editar la política de confianza de un rol que ya existe

Si el rol ya está creado y el CD falla con `Not authorized to perform sts:AssumeRoleWithWebIdentity`:

1. **IAM → Roles → `<nombre-del-rol>` → pestaña Trust relationships → Edit trust policy**.
2. Pegar el contenido de `trust-policy.json` y reemplazar `<CUENTA>` por el ID real de la cuenta (o dejar el `Federated` que ya tiene el rol, si apunta al mismo proveedor OIDC). Lo único que cambia es el `sub`, que ahora es una lista con los dos formatos.
3. **Update policy**. El cambio rige de inmediato: no hay que tocar los Secrets de GitHub.
4. En GitHub, **Actions → la ejecución fallida del CD → Re-run failed jobs**. No hace falta otro commit.

## 5. GitHub

1. **Settings → Environments → New environment** `production`.
2. En Deployment branches, permitir **solo `main`**.
3. Agregar estos Secrets del environment:
   - `AWS_ROLE_ARN`: ARN del rol (`arn:aws:iam::<CUENTA>:role/<nombre-del-rol>`)
   - `S3_BUCKET`: nombre del bucket
   - `CF_DISTRIBUTION_ID`: ID de la distribución (ej. `E1ABCDEF2GHIJ`)
4. Agregar la Variable `PROD_URL` con la URL `https://dxxxx.cloudfront.net`.

El workflow de CD debe tener `environment: production` y `permissions: id-token: write` para pedir el token OIDC.

## 6. Problemas comunes

| Error | Causa probable |
|---|---|
| `Not authorized to perform sts:AssumeRoleWithWebIdentity` | El `sub` de la política de confianza no coincide. Debe incluir `repo:eneculb@271840254/DentaRed@1483109683:environment:production`, que es el formato que manda GitHub con *immutable subject* activo (respeta mayúsculas). El `sub` real que llegó se ve en CloudTrail, evento `AssumeRoleWithWebIdentity`. Revisar también que el job declare `environment: production` y `id-token: write`. |
| `AccessDenied` al leer la URL de CloudFront | Falta la bucket policy de OAC, o el origen usa el endpoint de sitio web en vez del REST. |
| `AccessDenied` en `aws s3 sync` | El `<BUCKET>` de la política de permisos no coincide con el bucket real. |
| La página no cambia después del deploy | Falta la invalidación (`aws cloudfront create-invalidation --paths "/*"`). |

## 7. Limpieza (jueves 10)

```bash
aws s3 rm s3://<BUCKET> --recursive && aws s3 rb s3://<BUCKET>
```

1. CloudFront: **Disable** la distribución, esperar a que quede *Deployed*, y luego **Delete**. Borrar también el **OAC**.
2. IAM: borrar el **rol** y el **proveedor OIDC**.
3. GitHub: borrar los Secrets y la variable del environment `production`.
4. **Billing → Cost Explorer**: confirmar USD 0.
