# Guía Rápida de Publicación Oficial a Coste 0,00 € Para Siempre (Firebase Spark + GitHub Actions NIST FDS)

Esta plataforma está diseñada específicamente para operar a **0,00 €/mes para siempre, sin introducir tarjeta bancaria** en ningún servicio:

1. **Cero almacenamiento de vídeos o fotos (`0 bytes` en nube):**
   - Los vídeos `.MP4` y fotografías `.JPG/.PNG` que arrastras en **«+ Ingesta BIM / Archivos»** se analizan **exclusivamente en la memoria RAM local de tu navegador** para parametrizar el modelo 3D y se destruyen en el acto (`URL.revokeObjectURL`). Jamás necesitas *Firebase Storage* (plan Blaze de pago).
2. **Alojamiento Web Oficial en tu cuenta de Firebase (Plan Spark Gratuito — 10 GB Hosting + Firestore JSON):**
   - Carpeta ya compilada lista para subir: `public/index.html`.
   - Desde una terminal en esta carpeta ejecuta:
     ```powershell
     npx firebase-tools login
     npx firebase-tools use --add
     npx firebase-tools deploy --only hosting,firestore:rules
     ```
   - Tu web quedará publicada en `https://TU-PROYECTO.web.app` con HTTPS oficial y enlaces directos para clientes (`https://TU-PROYECTO.web.app/?vista-cliente=1&autoplay=1`).
3. **Cálculo CFD Oficial `NIST FDS v6` para Industria / OCA sin instalar nada en tu PC (0,00 €):**
   - Sube este repositorio a una cuenta gratuita de GitHub (incluye `.github/workflows/nist-fds-cloud.yml`).
   - En la web pulsa **«CFD Oficial FDS»**, descarga el `.fds` o introduce tu `usuario/repositorio` y pulsa **«Ejecutar en Nube»**: el servidor Linux gratuito de GitHub descarga el ejecutable oficial de NIST, corre el cálculo FDS v6 y te devuelve las gráficas `.csv` y archivos Smokeview sin instalar nada en tu ordenador.
