# Vekto Drive Nicaragua — Plataforma de Movilidad Urbana (Motos, Carros y Envíos)

Plataforma completa estilo **inDrive + Uber** lista para piloto en ciudades de Nicaragua (**Estelí, Matagalpa, Jinotega, Chinandega, Juigalpa, Bluefields, Rivas** y cualquier ciudad que crees en 1 clic desde el Admin).

Incluye **dos WebApps independientes** en un monorepo sincronizadas en tiempo real contra **Google Sheets + Google Drive (Google Apps Script)**, con **Modo Demo/Sandbox instantáneo** si aún no has configurado `.env`.

---

## Arquitectura del Monorepo

```text
/
├── apps/
│   ├── movilidad-app/        # WebApp 1 (Puerto 3000): PWA Móvil Pasajeros + Conductores
│   └── admin-webapp/         # WebApp 2 (Puerto 3001): Centro de Control Admin Independiente
├── packages/
│   └── shared/               # Tipos TS, validadores NI (+505/Cédula/Placa), motor tarifas km, Waze/GMaps, Repository
├── google-apps-script/       # Backend REST + Auto-generador 16+ pestañas Sheets/Drive + 4 Triggers Automáticos
├── scripts/
│   └── simulate-e2e.mjs      # Simulador automatizado End-to-End (9 etapas)
├── .github/workflows/ci.yml  # CI automático: build shared + typecheck + lint + build ambas WebApps
├── .env.example
└── ARCHITECTURE.md
```

### Pilares Clave Incluidos
- **Tarifas Transparentes por Kilómetro (OSRM + Leaflet)**: Moto **`C$20/km`**, Carro **`C$40/km`**, Carro A/C (`+C$10`), Envíos Moto (`C$20/km`), redondeo configurable (`C$5`), referencia en `USD` y modo **Subasta inDrive** o **Tarifa Fija** por ciudad.
- **Punto de Referencia Obligatorio (Nicaragua)** en cada solicitud y en direcciones favoritas.
- **Navegación Externa Directa**: Botones dedicados para **Waze** y **Google Maps** tanto al punto de recogida como al destino final.
- **Doble Chat Integrado**: **Chat del Viaje** (Pasajero ↔ Conductor con respuestas rápidas y reenvío de referencia) + **Chat de Soporte en Vivo** conectado a la Bandeja Admin.
- **Requisitos Exactos inDrive Nicaragua + SLA 48 Horas**: Cédula, Selfie con Cédula, Récord de Policía, Licencia Cat. 1/2/3/4, Circulación, Seguro Obligatorio **SOA (Ley 431)**, 4 fotos del vehículo + cola Admin con semáforo 🟢/🟡/🔴 y aprobación/corrección/rechazo en 1 clic.
- **Modelo Comercial 0% Comisión → Switch 1 Clic**: Lanzamiento 100% gratis para conductores con insignia *Conductor Fundador*; activa comisiones en 1 clic (global o por ciudad) y habilita automáticamente la Billetera Prepago con cuentas BAC, Banpro, LAFISE y Ficohsa.
- **Escudo de Seguridad**: Enlace público en vivo (`/rastreo/{token}`), botón SOS (`118` Policía / `128` Cruz Roja), alerta crítica sonora en el Admin y aviso WhatsApp a contactos de emergencia.

---

## 1. Prueba Local Instantánea (Modo Demo/Sandbox)

No necesitas configurar nada para probar todo el sistema ahora mismo:

```bash
# 1. Instalar dependencias del monorepo
npm install

# 2. Compilar el motor compartido
npm run build:shared

# 3. Ejecutar el simulador End-to-End (9 etapas completas)
npm run simulate:e2e

# 4. Levantar ambas WebApps en paralelo (dos terminales)
npm run dev:movilidad   # http://localhost:3000 (PWA Pasajeros + Conductores)
npm run dev:admin       # http://localhost:3001 (Centro de Control Admin + /simulador)
```

### Credenciales Demo Piloto
- **WebApp Admin (`http://localhost:3001`)**:
  - SuperAdmin: `admin@vektodrive.ni` / `VektoAdmin2026!`
  - Validador 48h: `validador@vektodrive.ni` / `VektoValida2026!`
  - Soporte: `soporte@vektodrive.ni` / `VektoSoporte2026!`
  - Finanzas: `finanzas@vektodrive.ni` / `VektoFinanzas2026!`
- **WebApp Movilidad (`http://localhost:3000`)**:
  - Pasajera Estelí: `+505 8821-4410` (PIN `1234`)
  - Conductor Moto Aprobado (Estelí): `+505 8412-3301` (`123456`)
  - Conductor Carro Aprobado (Estelí): `+505 8650-7712` (`123456`)
  - Conductor En Revisión 48h (Matagalpa): `+505 8920-5514` (`123456`)

---

## 2. Publicar en GitHub

```bash
git init
git add .
git commit -m "feat: Vekto Drive Nicaragua — Monorepo Piloto Completo (Movilidad + Admin + GAS)"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/vekto-drive-nicaragua.git
git push -u origin main
```

GitHub Actions ejecutará automáticamente `.github/workflows/ci.yml` verificando `build:shared`, `typecheck`, `lint`, `build:admin` y `build:movilidad`.

---

## 3. Configurar Backend y Base de Datos en Google Sheets (1 Clic)

1. Ve a [script.google.com](https://script.google.com) y crea un proyecto nuevo: **`Vekto Drive Nicaragua Backend`**.
2. En **Configuración del proyecto**, marca **"Mostrar el archivo de manifiesto appsscript.json en el editor"**.
3. Reemplaza el contenido de `appsscript.json` con `google-apps-script/appsscript.json`.
4. Crea cada archivo `.gs` copiando su código exacto desde `google-apps-script/`:
   - `Helpers.gs`
   - `SetupDatabase.gs`
   - `Config.gs`
   - `Auth.gs`
   - `Drivers.gs`
   - `Rides.gs`
   - `Chat.gs`
   - `SupportChat.gs`
   - `Wallet.gs`
   - `AdminAutomation.gs`
   - `Triggers.gs`
   - `Code.gs`
5. Selecciona el archivo **`SetupDatabase.gs`**, elige la función **`inicializarPlataformaPiloto`** y presiona **Ejecutar** (otorga permisos a Sheets, Drive y Triggers):
   - Creará automáticamente el Google Sheet **`Vekto_Drive_Piloto_Nicaragua_DB`** con todas las pestañas estilizadas, validaciones y datos semilla de Nicaragua (`C$20/km` Moto, `C$40/km` Carro, 7 ciudades, bancos locales).
   - Creará las carpetas `/Piloto_Movilidad_NI/` en Google Drive (`Conductores/`, `Soporte/`, `Branding/`, `Recargas/`, `Backups/`).
   - Instalará automáticamente los **4 Triggers programados** (SLA 48h cada hora, Guardia vencimientos 7:00 AM, Limpieza cada 15 min y Resumen KPI diario).
   - Revisa el **Registro de ejecución** para copiar el enlace directo del Google Sheet generado.
6. Despliega el backend como API REST:
   - Haz clic en **Implementar → Nueva implementación → Aplicación web**.
   - **Ejecutar como**: `Yo` (tu cuenta Google).
   - **Quién tiene acceso**: `Cualquier usuario` (*Anyone*).
   - Copia la URL resultante (`https://script.google.com/macros/s/XXXX/exec`).

---

## 4. Desplegar Ambas WebApps Independientemente en Vercel

Crea **dos proyectos separados en Vercel** apuntando al mismo repositorio de GitHub:

### Proyecto 1 — App de Movilidad (Pasajeros y Conductores)
- **Root Directory**: `apps/movilidad-app`
- **Build Command**: `cd ../.. && npm run build:shared && npm run build:movilidad`
- **Output Directory**: `.next`
- **Variables de Entorno**:
  - `NEXT_PUBLIC_GAS_API_URL` = `https://script.google.com/macros/s/XXXX/exec`
  - `NEXT_PUBLIC_API_KEY` = `vekto-piloto-ni-2026`
  - `NEXT_PUBLIC_MOVILIDAD_URL` = `https://app.tudominio.ni`
  - `NEXT_PUBLIC_OSRM_BASE_URL` = `https://router.project-osrm.org`
  - `NEXT_PUBLIC_FORCE_SANDBOX` = `false`

### Proyecto 2 — Centro de Control Admin Independiente
- **Root Directory**: `apps/admin-webapp`
- **Build Command**: `cd ../.. && npm run build:shared && npm run build:admin`
- **Output Directory**: `.next`
- **Variables de Entorno**:
  - `NEXT_PUBLIC_GAS_API_URL` = `https://script.google.com/macros/s/XXXX/exec`
  - `NEXT_PUBLIC_API_KEY` = `vekto-piloto-ni-2026`
  - `NEXT_PUBLIC_ADMIN_URL` = `https://admin.tudominio.ni`
  - `NEXT_PUBLIC_MOVILIDAD_URL` = `https://app.tudominio.ni`
  - `NEXT_PUBLIC_FORCE_SANDBOX` = `false`

> **Tip:** Si deseas lanzar una demostración interactiva instantánea en Vercel sin conectar todavía Google Apps Script, deja `NEXT_PUBLIC_GAS_API_URL` vacío y `NEXT_PUBLIC_FORCE_SANDBOX=true`.

---

## 5. Verificación Completa de Producción

```bash
npm run build         # Compila @vekto/shared + apps/admin-webapp + apps/movilidad-app
npm run typecheck     # Verifica TypeScript estricto en los 3 paquetes
npm run lint          # Verifica ESLint de Next.js en ambas WebApps
npm run simulate:e2e  # Valida las 9 etapas End-to-End de negocio
```
