# Bus Alacant

Aplicación web para saber cuándo pasa el próximo **autobús urbano de Alicante** por tu parada, ver el horario de cualquier día y planificar viajes con transbordo. Está pensada para el móvil (Android y iPhone), se instala como una app y funciona sin conexión. No usa servidor propio, cuentas ni claves.

**Abrir la app: https://jpm70.github.io/Bus-Alacant/**

> **App no oficial, sin relación con Vectalia, la UTE MIA ni el Ayuntamiento.** Son horas **previstas**: no incluyen retrasos ni la posición de los autobuses. Para la espera en directo está la app oficial Alicante Bus.

## De dónde salen los horarios

Del GTFS que el operador entrega al [Punto de Acceso Nacional](https://nap.transportes.gob.es/) del Ministerio de Transportes, descargado de la copia diaria de [Mobility Database](https://mobilitydatabase.org/feeds/gtfs/mdb-2822).

- `scripts/update-timetable.mjs` lo descarga, lo comprueba y genera `src/data/timetable.json`.
- El workflow lo hace **cada madrugada**. Si la descarga falla o el fichero no cuadra (faltan líneas o días, horas desordenadas, pocos viajes…), sigue publicada la versión anterior.
- La app muestra la fecha del horario y avisa si lleva más de 14 días sin renovarse o no cubre el día de hoy.

### Correcciones

Las horas del fichero son buenas, pero **no siempre acierta con los días en que circula cada línea**. `scripts/corrections.mjs` lo ajusta con lo que publican Vectalia y el Ayuntamiento, sin añadir nunca un bus que no esté en el fichero:

| Qué trae el fichero | Qué hace la app |
| --- | --- |
| Festivos: unas líneas de domingo y otras de laborable | Todas con horario de domingo, como publica Vectalia |
| Nocturnas 03N, 13N y 22N todas las noches y superpuestas | Noches de viernes, sábado y víspera de festivo |
| 16 y 17 (mercadillo) de lunes a sábado | Jueves y sábados |
| 39 también en fin de semana y vacaciones | Solo laborables, y sin servicio en las vacaciones anunciadas |
| 191 y 192 (días de partido) todos los domingos | No se muestran |
| CSB (lanzadera del castillo) | No se muestra: sin confirmar |
| Nochebuena y Nochevieja como días normales | Última salida a las 21:00 y sin nocturnas |

### Mantenimiento

- **Cada año:** añadir los dos festivos locales en `LOCAL_HOLIDAYS`, y en `DATED` el cierre de la 39 por vacaciones y el horario de Nochebuena y Nochevieja (`scripts/corrections.mjs`).
- **Cuando haya desvíos importantes:** añadirlos en `src/data/notices.ts`, desde los [avisos del Ayuntamiento](https://www.alicante.es/es/contenidos/alertas-transporte-publico).

## Funciones

- **Paradas cercanas** con sus próximos buses. La ubicación se usa en el móvil y no se envía.
- **Buscador** por nombre, lugar o número de parada, y paradas favoritas.
- **Próximos buses** y horario completo de cualquier fecha publicada, con el recorrido de cada viaje.
- **Cómo ir** de un sitio a otro, andando y con transbordos, ahora o en otro momento.
- **Líneas** con sus paradas, primera y última salida y frecuencia.
- Avisos de desvíos y días especiales, modo oscuro y enlaces para compartir (`#/parada/2606`).

Fuera de su alcance: líneas metropolitanas (21, 23, 24…), aeropuerto (C-6) y tarifas.

## Uso en local

Hace falta Node.js 22 o superior y [Bun](https://bun.sh).

```bash
bun install
bun run dev        # servidor de desarrollo
bun run horarios   # renovar el horario
bun run test       # tests
bun run lint       # tipos
bun run build      # web estática en dist/
```

## Estructura

```text
scripts/update-timetable.mjs   GTFS -> timetable.json
scripts/corrections.mjs        Correcciones de los días de servicio
src/data/                      Horario generado, líneas, paradas y avisos
src/utils/schedule.ts          Próximas salidas, horario por fecha y buscador
src/utils/planner.ts           Viajes con transbordos (RAPTOR)
src/components/                Pantallas
```

Hecha con React 19, TypeScript, Vite y Tailwind CSS. Hermana de [TRAM Alacant](https://github.com/jpm70/TRAM-Alacant).
