# Arquitectura del Sistema — Vekto Drive Nicaragua (Piloto Urbano)

## 1. Visión General

**Vekto Drive** es una plataforma de movilidad urbana bajo demanda para **Motos, Carros, Carro A/C y Envíos/Mandados** diseñada específicamente para ciudades intermedias de Nicaragua (Estelí, Matagalpa, Jinotega, Chinandega, Juigalpa, Bluefields, Rivas, etc.) donde no operan inDrive ni Uber.

El sistema opera como un **monorepo con dos WebApps independientes** sincronizadas contra una **única base de datos en Google Sheets + Google Drive**, desacopladas mediante un patrón *Repository* en `packages/shared` que permite escalar en el futuro a Supabase/PostgreSQL sin modificar el código de las interfaces.

```text
/
├── apps/
│   ├── movilidad-app/        # WebApp 1 (Puerto 3000): PWA Móvil Pasajeros + Conductores
│   └── admin-webapp/         # WebApp 2 (Puerto 3001): Centro de Control Admin Independiente
├── packages/
│   └── shared/               # Tipos TS, validadores Nicaragua, motor tarifas C$/km, links Waze/GMaps, API Repo
├── google-apps-script/       # Backend REST en Google Apps Script + Auto-Setup Sheets/Drive + Triggers
├── .github/workflows/ci.yml  # CI automático: build shared + typecheck + lint + build ambas WebApps
├── .env.example              # Configuración de entorno (con Modo Demo/Sandbox automático si está vacío)
├── ARCHITECTURE.md           # Documentación técnica de arquitectura y esquema de datos
└── README.md                 # Guía paso a paso de despliegue (Fase 6)
```

---

## 2. Flujo de Datos y Desacoplamiento

```text
┌────────────────────────────┐         ┌────────────────────────────┐
│   apps/movilidad-app       │         │   apps/admin-webapp        │
│  (PWA Pasajero/Conductor)  │         │  (Centro de Control Admin) │
│  Next.js + Tailwind + TS   │         │  Next.js + Tailwind + TS   │
└─────────────┬──────────────┘         └──────────────┬─────────────┘
              │                                       │
              └───────────────────┬───────────────────┘
                                  │
                    ┌─────────────▼─────────────┐
                    │   packages/shared         │
                    │ • Motor Tarifas (C$20/40) │
                    │ • Deep Links Waze/GMaps   │
                    │ • Validadores NI (+505)   │
                    │ • DataRepository Adapter  │
                    └─────────────┬─────────────┘
                                  │
              ┌───────────────────┴───────────────────┐
              │                                       │
   [Modo Producción: GAS URL]             [Modo Sandbox Local]
              │                                       │
┌─────────────▼──────────────┐         ┌──────────────▼──────────────┐
│  Google Apps Script REST   │         │ LocalStorage / Broadcast    │
│  (Code.gs + LockService)   │         │ Sync Engine (Demo Instant.) │
└─────────────┬──────────────┘         └─────────────────────────────┘
              │
   ┌──────────┴──────────┐
   ▼                     ▼
Google Sheets         Google Drive
(16+ Pestañas)     (/Piloto_Movilidad_NI/)
```

---

## 3. Esquema de Base de Datos en Google Sheets (`SetupDatabase.gs`)

La función maestra de 1 clic `inicializarPlataformaPiloto()` crea automáticamente el archivo `Vekto_Drive_Piloto_Nicaragua_DB`, aplica estilos, congela encabezados, configura listas desplegables (DataValidation), crea las carpetas de Drive, siembra datos reales de Nicaragua e instala los triggers automáticos.

### 16 Pestañas Operativas + Tablas de Auditoría/KPIs

| # | Pestaña | Propósito Principal |
|---|---|---|
| 1 | `Config_Global_Personalizacion` | 100% de marca, colores, logos, tema, banners, tasa USD/NIO, modo mantenimiento, emergencias 118/128, redondeo C$5, feature flags ON/OFF |
| 2 | `Plantillas_y_Textos` | Mensajes WhatsApp (48h, aprobado, corrección, rechazo, SOS), respuestas rápidas de Chat del Viaje y Chat de Soporte, motivos de cancelación y etiquetas |
| 3 | `Requisitos_Documentales_Config` | Catálogo dinámico de documentos inDrive Nicaragua por modalidad (`TODOS`, `MOTO`, `CARRO`), instrucciones de foto y control de vencimiento |
| 4 | `Cuentas_Bancarias_Recarga` | Cuentas locales (BAC, Banpro, Lafise, Ficohsa) para recargas de billetera al activar comisiones |
| 5 | `Config_Ciudades` | Ciudades de Nicaragua con tarifas por km (`C$20/km` Moto, `C$40/km` Carro por defecto), modo `SUBASTA_INDRIVE` o `TARIFA_FIJA`, switch `modo_lanzamiento_gratis` (0% comisión) |
| 6 | `Pasajeros` | Perfiles `+505`, PIN hash, verificación opcional de cédula, hasta 3 contactos de emergencia y direcciones favoritas con punto de referencia |
| 7 | `Conductores` | Expediente completo inDrive NI, estado de verificación, temporizador SLA 48h (`fecha_limite_48h`), ubicación GPS, `app_navegacion_preferida` (Waze/GMaps), insignia Fundador y billetera |
| 8 | `Vehiculos` | Moto/Sedán/Hatchback/SUV, placa nicaragüense, Tarjeta de Circulación, SOA (Ley 431), Inspección Mecánica y 4 fotos obligatorias |
| 9 | `Viajes` | Ciclo completo (`BUSCANDO -> ASIGNADO -> CONDUCTOR_LLEGO -> EN_CURSO -> COMPLETADO/CANCELADO`), puntos de referencia, km exactos, precio/km aplicado, desglose 0% comisión o comisión cobrada y `token_rastreo_publico` |
| 10 | `Ofertas_Subasta` | Contraofertas de conductores estilo inDrive con ETA en minutos y expiración automática |
| 11 | `Chat_Viajes` | Mensajería en vivo Pasajero <-> Conductor con respuestas rápidas, reenvío de punto de referencia y estado de lectura |
| 12 | `Chat_Soporte` | Mensajería en vivo Usuario/Conductor <-> Equipo Admin con adjuntos en Google Drive |
| 13 | `Alertas_SOS_Soporte` | Tickets de soporte y alertas críticas SOS con prioridad (`CRITICA`, `ALTA`, `NORMAL`) y coordenadas GPS |
| 14 | `Billetera_Movimientos` | Recargas con comprobante, descuentos de comisión por viaje, bonos de lanzamiento/referido y ajustes de administrador |
| 15 | `Calificaciones` | Evaluación mutua 1–5 estrellas, etiquetas rápidas y bloqueo de emparejamiento |
| 16 | `Cupones_Referidos` | Códigos promocionales, descuentos en C$ o % y control de usos por referido |
| 17 | `Admins_Logs` | Bitácora inmutable de cada acción de administrador y triggers automáticos |
| 18 | `Admins_Usuarios` | Cuentas RBAC del Panel Admin (`SUPERADMIN`, `VALIDADOR`, `FINANZAS`, `SOPORTE`) con contraseña hasheada SHA-256 |
| 19 | `Resumen_Diario_KPIs` | Consolidado diario generado automáticamente por `Triggers.gs` (viajes, km recorridos, conductores nuevos, tickets resueltos) |

---

## 4. Estructura de Carpetas en Google Drive

```text
/Piloto_Movilidad_NI/
├── Conductores/{conductor_id}/   # Cédula, Selfie, Récord Policía, Licencia, SOA, Circulación, 4 fotos vehículo
├── Soporte/{ticket_id}/          # Capturas y fotos adjuntas en el Chat de Soporte
├── Branding/                     # Logos, favicons y splash screens subidos desde el Estudio Admin
├── Recargas/{conductor_id}/      # Comprobantes bancarios de recarga de billetera
└── Backups/                      # Respaldos completos del Google Sheet generados en 1 clic
```

---

## 5. Estrategia de Concurrencia (`LockService`)

Google Sheets no posee transacciones ACID nativas; por ello, todas las operaciones críticas en `google-apps-script/` se ejecutan dentro de `withScriptLock(callback, 15000)` (`LockService.getScriptLock()`):

- **Aceptar oferta / asignar viaje (`acceptOffer`)**: Garantiza que un viaje en estado `BUSCANDO` solo pueda asignarse a un único conductor.
- **Aprobar / corregir / rechazar conductor (`approveDriverOneClick`, etc.)**: Evita colisiones entre dos validadores revisando la cola SLA 48h.
- **Acreditar recarga o descontar comisión (`approveRecharge`, `completeRide`)**: Garantiza atomicidad en `saldo_billetera_nio`.
- **Crear ticket o disparar alerta SOS (`createSupportTicket`, `triggerSOSAlert`)**: Asegura IDs secuenciales únicos y consistencia entre `Alertas_SOS_Soporte` y `Chat_Soporte`.

---

## 6. Motor de Tarifas por Kilómetro y Navegación

- **Cálculo de distancia real por calles**: OSRM (`router.project-osrm.org/route/v1/driving/...`) con costo cero para el piloto; preparado con adaptador a Google Maps Directions API si se configura clave en el Admin.
- **Fórmula por defecto (editable en vivo desde Admin por ciudad)**:
  - **Moto**: `max(tarifa_min_moto_nio, tarifa_base_moto_nio + distancia_km * 20)` -> **C$20/km**.
  - **Carro**: `max(tarifa_min_carro_nio, tarifa_base_carro_nio + distancia_km * 40)` -> **C$40/km** (+ recargo opcional `recargo_carro_ac_nio` para Carro A/C).
  - **Redondeo**: Múltiplo configurable (por defecto `C$5`) para facilitar vuelto en efectivo en Nicaragua.
- **Navegación Externa Obligatoria**:
  - **Waze**: `https://waze.com/ul?ll={lat},{lng}&navigate=yes`
  - **Google Maps**: `https://www.google.com/maps/dir/?api=1&destination={lat},{lng}&travelmode=driving`

---

## 7. Automatizaciones Programadas (`Triggers.gs`)

1. **Monitor SLA 48 horas (cada 1 hora)**: Recalcula horas transcurridas de solicitudes `EN_REVISION`; eleva alerta crítica a las `>=36h` o vencidas (`>=48h`) y crea registro prioritario en `Alertas_SOS_Soporte`.
2. **Guardia de vencimientos documentales (diario 07:00 AM Managua)**: Revisa vencimientos de Licencia, SOA y Récord de Policía; emite alertas a 15, 7 y 1 día, y suspende automáticamente (`SUSPENDIDO`) al vencer.
3. **Limpieza automática (cada 15 minutos)**: Expira solicitudes de viaje `BUSCANDO` y ofertas de subasta vencidas.
4. **Resumen operativo diario (diario 11:55 PM Managua)**: Consolida KPIs del día en `Resumen_Diario_KPIs`.

---

## 8. Ruta de Migración Futura (Sheets -> Supabase / PostgreSQL)

Todas las llamadas del frontend pasan por la interfaz `VektoDataRepository` en `packages/shared`. Para migrar a PostgreSQL/Supabase:
1. Crear las tablas SQL replicando el esquema exacto de las pestañas documentadas arriba.
2. Implementar `SupabaseRepository implements VektoDataRepository`.
3. Cambiar la fábrica de repositorio según variable de entorno — sin modificar ni un solo componente React en `apps/movilidad-app` ni `apps/admin-webapp`.
