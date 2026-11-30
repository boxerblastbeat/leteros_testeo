# Cómo llevar el módulo `Estudio Láser & CNC` a `letrerosolivar.com`

Este módulo está **100% encapsulado** en esta única carpeta (`src/components/intranet/laser/`).
No requiere cambios en Supabase y no afecta la Web Pública.

## Pasos para instalarlo en el repositorio de `letrerosolivar.com` (2 minutos)

1. **Instala la librería de remoción de fondo IA (carga bajo demanda):**
   ```bash
   npm install @imgly/background-removal
   ```

2. **Copia la carpeta completa:**
   ```
   src/components/intranet/laser/
   ```
   dentro de `src/components/intranet/` en el repo de `letrerosolivar.com`.

2. **Conecta la pestaña en `src/components/intranet/IntranetApp.jsx`:**
   - Importa el ícono `Sparkles` desde `lucide-react`.
   - En `TAB_LOADERS`: agrega `laser: () => import('./laser/LaserCncStudio'),`
   - Declara: `const LaserCncStudio = lazy(TAB_LOADERS.laser);`
   - En `ROLE_ALLOWED_TABS`: agrega `'laser'` a `admin`, `ventas` y `taller`.
   - En `navItems`: agrega `{ id: 'laser', label: 'Láser & CNC', icon: Sparkles },`
   - En `<main>`: agrega:
     ```jsx
     {activeTab === 'laser' && (
       <Suspense fallback={<PanelFallback label="Cargando Estudio Láser & CNC..." />}>
         <LaserCncStudio />
       </Suspense>
     )}
     ```

3. Ejecuta `npm run build` y haz `git push` a `main` — ¡listo!
