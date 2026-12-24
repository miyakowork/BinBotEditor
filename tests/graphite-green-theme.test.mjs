import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const tokensSource = read('src/theme/tokens.ts');
const tailwindSource = read('tailwind.config.js');
const css = read('src/index.css');
const editorSource = read('src/components/Editor.tsx');
const tabSource = read('src/components/TabBar.tsx');
const fileTreeSource = read('src/components/FileTree.tsx');
const markdownToolbarSource = read('src/components/MarkdownToolbar.tsx');
const sidebarModeToggleSource = read('src/components/MarkdownSidebarModeToggle.tsx');
const jsonToolbarSource = read('src/components/JsonToolbar.tsx');
const fileIconsSource = read('src/utils/fileIcons.ts');

function sourceFiles(dir) {
  const out = [];
  for (const name of readdirSync(new URL(`../${dir}`, import.meta.url))) {
    const rel = `${dir}/${name}`;
    const stat = statSync(new URL(`../${rel}`, import.meta.url));
    if (stat.isDirectory()) out.push(...sourceFiles(rel));
    else if (/\.(tsx?|css)$/.test(name)) out.push(rel);
  }
  return out;
}

test('DESIGN.md locks the A′ Graphite Green spec and Motion Spec v1', () => {
  const design = read('DESIGN.md');
  assert.match(design, /^# BinBot Editor · Design Spec（A′ · Graphite Green）/);
  assert.match(design, /## 6\. Motion Spec（v1）/);
  assert.match(design, /#101113/);
  assert.match(design, /#3DDC84/);
  assert.match(design, /#5B9DFF/);
  assert.match(design, /#F0625A/);
});

test('central tokens define the A′ graphite palette, syntax colors, and effects', () => {
  assert.match(tokensSource, /background: '#101113'/);
  assert.match(tokensSource, /foreground: '#F2F3F5'/);
  assert.match(tokensSource, /card: '#17181B'/);
  assert.match(tokensSource, /primary: '#3DDC84'/);
  assert.match(tokensSource, /'primary-foreground': '#0B0F0C'/);
  assert.match(tokensSource, /secondary: '#2A2D32'/);
  assert.match(tokensSource, /muted: '#1F2125'/);
  assert.match(tokensSource, /'muted-foreground': '#9BA1AB'/);
  assert.match(tokensSource, /destructive: '#F0625A'/);
  assert.match(tokensSource, /border: '#22252A'/);
  assert.match(tokensSource, /input: '#34373D'/);
  assert.match(tokensSource, /ring: '#5B9DFF'/);
  assert.match(tokensSource, /sidebar: '#17181B'/);
  assert.match(tokensSource, /export const DIM_TOKEN = '#6B717B'/);
  assert.match(tokensSource, /'syn-kw': '#B79CFF'/);
  assert.match(tokensSource, /'syn-typ': '#7CC4F5'/);
  assert.match(tokensSource, /'syn-str': '#8FD9A8'/);
  assert.match(tokensSource, /'syn-num': '#E9B27A'/);
  assert.match(tokensSource, /'syn-com': '#6B717B'/);
  assert.match(tokensSource, /'syn-fn': '#9CC2FF'/);
  assert.match(tokensSource, /'syn-pn': '#9BA1AB'/);
  assert.match(tokensSource, /'floating-shadow': '0 24px 60px rgba\(0, 0, 0, 0\.55\)'/);
  assert.match(tokensSource, /'glow': '0 0 8px rgba\(61, 220, 132, 0\.35\)'/);
  assert.match(tokensSource, /'scrim': 'rgba\(2, 6, 23, 0\.62\)'/);
  assert.match(tokensSource, /export type ThemeMode = 'dark' \| 'light'/);
  assert.match(tokensSource, /export const THEME_STORAGE_KEY = 'binbot-theme'/);
  assert.match(tokensSource, /export function getStoredTheme\(\): ThemeMode/);
  assert.match(tokensSource, /export function setStoredTheme\(theme: ThemeMode\): void/);
  assert.match(tokensSource, /export function applyTheme\(theme: ThemeMode = getStoredTheme\(\)\): void/);
  assert.match(tokensSource, /root\.classList\.toggle\('dark', theme === 'dark'\)/);
  assert.match(tokensSource, /export const LIGHT_COLOR_TOKENS = \{[\s\S]*?background: '#F6F7F9',[\s\S]*?foreground: '#171A1F',[\s\S]*?primary: '#0E855C',[\s\S]*?ring: '#2563EB',[\s\S]*?'active-line-bg': '#E9ECF0'/);
  assert.match(tokensSource, /export const LIGHT_DIM_TOKEN = '#858D99'/);
  assert.match(tokensSource, /export const LIGHT_SYNTAX_TOKENS = \{[\s\S]*?'syn-kw': '#6440BC',[\s\S]*?'syn-str': '#1D7552'/);
  const main = read('src/main.tsx');
  assert.match(main, /applyTheme\(\);/);
  for (const weight of ['400', '500', '600']) {
    assert.match(main, new RegExp(`@fontsource/inter/${weight}\\.css`));
    assert.match(main, new RegExp(`@fontsource/jetbrains-mono/${weight}\\.css`));
  }
});

test('motion tokens define Motion Spec v1 durations and easings', () => {
  assert.match(tokensSource, /'motion-fast': '80ms'/);
  assert.match(tokensSource, /'motion-base': '120ms'/);
  assert.match(tokensSource, /'motion-panel': '160ms'/);
  assert.match(tokensSource, /'motion-hold': '600ms'/);
  assert.match(tokensSource, /'motion-loop': '800ms'/);
  assert.match(tokensSource, /'motion-pulse': '850ms'/);
  assert.match(tokensSource, /'ease-out': 'cubic-bezier\(0\.16, 1, 0\.3, 1\)'/);
  assert.match(tokensSource, /'ease-in': 'cubic-bezier\(0\.55, 0, 1, 0\.45\)'/);
  assert.match(tokensSource, /'ease-in-out': 'cubic-bezier\(0\.45, 0, 0\.55, 1\)'/);
  assert.match(tokensSource, /'ease-spring': 'cubic-bezier\(0\.3, 1\.25, 0\.5, 1\)'/);
});

test('tailwind maps semantic colors, fonts, and motion animations to runtime tokens', () => {
  assert.match(
    tailwindSource,
    /tokenColors\.map\(\(name\) => \[name, `rgb\(var\(--\$\{name\}\) \/ <alpha-value>\)`\]\)/,
  );
  for (const name of ['background', 'card', 'popover', 'primary', 'secondary', 'muted', 'accent', 'destructive', 'border', 'input', 'ring', 'dim']) {
    assert.match(tailwindSource, new RegExp(`'${name}'`), name);
  }
  assert.match(tailwindSource, /'"Inter"'/);
  assert.match(tailwindSource, /'"JetBrains Mono"'/);
  assert.match(tailwindSource, /spin: 'spin 800ms linear infinite'/);
  assert.match(tailwindSource, /'save-pulse': 'save-pulse var\(--motion-pulse\) var\(--ease-out\) 1'/);
  assert.match(tailwindSource, /'dialog-in': 'dialog-in var\(--motion-panel\) var\(--ease-out\) both'/);
  assert.match(tailwindSource, /'fade-in': 'fade-in var\(--motion-base\) var\(--ease-out\) both'/);
  assert.doesNotMatch(tailwindSource, /#7047E8|#6038D9|brand:/);
});

test('index.css consumes tokens and follows the motion constraints', () => {
  assert.match(css, /:root\s*\{[^}]*--radius:\s*4px;[^}]*--radius-sheet:\s*8px;[^}]*--ui-font-size:\s*16px;/);
  assert.doesNotMatch(css, /#7047e8|#6038d9|112,\s*71,\s*232|#2563eb|#60a5fa|#d0d7de/i);
  assert.match(css, /\.press-key\s*\{[\s\S]*?transform var\(--motion-fast\) var\(--ease-out\)/);
  assert.match(css, /\.press-key:active:not\(:disabled\)\s*\{\s*transform: translateY\(1px\);\s*\}/);
  assert.doesNotMatch(css, /\.cm-activeLine\s*\{[^}]*box-shadow/);
  assert.match(css, /\.cm-editor \.cm-gutters \{[\s\S]*?background: rgb\(var\(--background\)\);[\s\S]*?\}/);
  assert.doesNotMatch(css, /\.cm-editor \.cm-gutters \{[^}]*opacity: 0/);
  assert.match(css, /\.cm-editor \.cm-foldGutter \{[^}]*opacity: 0;[^}]*transition: opacity var\(--motion-base\)/);
  assert.match(css, /\.cm-editor \.cm-gutters:hover \.cm-foldGutter \{\s*opacity: 1;\s*\}/);
  assert.match(css, /\.cm-editor \.cm-activeLineGutter \{\s*background: var\(--active-line-bg\);/);
  assert.match(editorSource, /'\.cm-activeLineGutter': \{\s*backgroundColor: 'var\(--active-line-bg\)'/);
  assert.match(read('src/theme/tokens.ts'), /'active-line-bg': '#1F2125'/);
  assert.match(css, /\.cm-cursor\s*\{[\s\S]*?border-left-color: rgb\(var\(--primary\)\);[\s\S]*?box-shadow: var\(--glow\);/);
  assert.match(css, /\.cm-searchMatch \{[\s\S]*?rgb\(var\(--ring\) \/ 0\.22\)/);
  assert.match(css, /\.cm-searchMatch-selected \{[\s\S]*?rgb\(var\(--ring\)\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?animation-duration: 0\.01ms !important/);
  assert.match(css, /\.animate-spin\s*\{\s*animation: spin 800ms linear infinite !important;\s*\}/);
  assert.doesNotMatch(css, /view-transition|backdrop-blur|theme-fade|surface-well|surface-key|animate-pulse-dot/);
});

test('dark and light themes switch from a single persisted toolbar button', () => {
  assert.doesNotMatch(read('src/store/editorStore.ts'), /toggleTheme|ThemeMode/);
  const app = read('src/App.tsx');
  assert.match(app, /const \[theme, setTheme\] = useState<ThemeMode>\(\(\) => getStoredTheme\(\)\)/);
  assert.match(app, /applyTheme\(theme\);[\s\S]*?setStoredTheme\(theme\);/);
  assert.match(app, /setTheme\(\(current\) => \(current === 'dark' \? 'light' : 'dark'\)\)/);
  assert.match(app, /<Toolbar[\s\S]*?theme=\{theme\}[\s\S]*?onToggleTheme=\{handleToggleTheme\}/);
  assert.match(app, /<Editor[\s\S]*?theme=\{theme\}/);
  assert.match(app, /<WelcomeScreen[\s\S]*?theme=\{theme\}/);
  assert.match(app, /<Settings theme=\{theme\} \/>/);
  const toolbar = read('src/components/Toolbar.tsx');
  assert.match(toolbar, /import \{ Moon, PanelLeft, Search, Settings, Sun \} from 'lucide-react';/);
  assert.match(toolbar, /theme === 'dark' \? '切换亮色模式' : '切换暗色模式'/);
  assert.match(toolbar, /theme === 'dark' \? <Sun className="w-4 h-4" \/> : <Moon className="w-4 h-4" \/>/);
  assert.match(toolbar, /onToggleTheme/);
  assert.doesNotMatch(read('src/utils/shortcuts.ts'), /toggle-theme|切换主题/);
  assert.doesNotMatch(read('src-tauri/src/lib.rs'), /toggle-theme|切换主题/);
  assert.match(read('src/components/Settings.tsx'), /theme === 'light' \? '浅色 · 日光' : '深色 · OLED'/);
  assert.match(read('src/components/Settings.tsx'), /theme === 'light' \? LIGHT_COLOR_TOKENS : COLOR_TOKENS/);
  assert.match(read('src/components/WelcomeScreen.tsx'), /theme === 'light' \? '浅色 · 日光' : '深色 · OLED'/);
  const bootHtml = read('index.html');
  assert.match(bootHtml, /localStorage\.getItem\('binbot-theme'\) === 'light' \? 'light' : 'dark'/);
  assert.match(bootHtml, /html\[data-theme="light"\]/);
  assert.match(bootHtml, /--boot-bg: #f6f7f9/);
});

test('components no longer hardcode palette colors or carry the old violet theme', () => {
  const paletteClass = /(?:bg|text|border|ring|fill|stroke|shadow)-(?:white|black|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)(?:-\d+)?\b/;
  for (const file of sourceFiles('src')) {
    if (file === 'src/theme/tokens.ts') continue;
    const source = read(file);
    assert.doesNotMatch(source, /rgba?\(112,\s*71,\s*232/, `${file} still uses brand violet`);
    const paletteMatches = source.match(new RegExp(paletteClass.source, 'g')) ?? [];
    assert.deepEqual(paletteMatches, [], `${file} hardcodes palette classes: ${paletteMatches.join(', ')}`);
  }
  assert.doesNotMatch(editorSource, /oneDark|defaultHighlightStyle/);
  assert.match(sidebarModeToggleSource, /selection-line bottom-0\.5 bg-primary/);
  assert.doesNotMatch(markdownToolbarSource, /sky-|blue-/);
  assert.doesNotMatch(jsonToolbarSource, /amber-|emerald-|red-/);
});

test('editor chrome uses hairline panels, signal-green current markers, and focus-blue hits', () => {
  assert.match(tabSource, /shadow-\[inset_0_2px_0_rgb\(var\(--primary\)\)\]/);
  assert.match(tabSource, /'text-muted-foreground hover:text-foreground'/);
  assert.match(tabSource, /before:bg-primary before:shadow-\[var\(--glow\)\]/);
  assert.match(tabSource, /w-\[7px\] h-7|w-\[7px\] h-\[7px\] rounded-full border-\[1\.5px\] border-current/);
  assert.match(fileTreeSource, /isActive[\s\S]*?'bg-accent text-accent-foreground before:absolute before:left-0 before:top-1\.5 before:bottom-1\.5 before:w-0\.5 before:rounded before:bg-primary'/);
  assert.match(fileTreeSource, /bg-card border-r border-border/);
  assert.doesNotMatch(fileTreeSource, /animate-pulse/);
  assert.match(read('src/App.tsx'), /flex-1 min-h-0 flex/);
  assert.match(read('src/components/StatusBar.tsx'), /shadow-\[var\(--glow\)\] animate-save-pulse/);
  assert.match(read('src/editor/searchPanel.tsx'), /rounded-xl border border-input bg-card/);
  assert.match(sidebarModeToggleSource, /useSelectionLine\(mode\)/);
  assert.match(css, /\.selection-line\s*\{[^}]*height: 2px;[^}]*transform-origin: left center;/);
  assert.match(fileIconsSource, /BRAND_COLORS/);
  assert.match(read('src/utils/brandIconPaths.ts'), /BRAND_ICON_PATHS/);
  assert.match(fileIconsSource, /javascript: '#F7DF1E'/);
  assert.doesNotMatch(fileIconsSource, /text-(?:yellow|blue|green|red|orange|pink|indigo|cyan|purple|gray)-\d/);
});

test('CodeMirror highlight and theme consume the syntax tokens', () => {
  assert.match(editorSource, /import \{ tags \} from '@lezer\/highlight'/);
  assert.match(editorSource, /const brandHighlightStyle = HighlightStyle\.define\(/);
  for (const token of ['syn-kw', 'syn-typ', 'syn-str', 'syn-num', 'syn-com', 'syn-fn', 'syn-pn']) {
    assert.match(editorSource, new RegExp(`rgb\\(var\\(--${token}\\)\\)`), token);
  }
  assert.match(editorSource, /function buildBrandTheme\(theme: ThemeMode\)/);
  assert.match(editorSource, /backgroundColor: 'var\(--selection-bg\)'/);
  assert.match(editorSource, /backgroundColor: 'var\(--active-line-bg\)'/);
  assert.match(editorSource, /borderLeftColor: 'rgb\(var\(--primary\)\)'/);
  assert.match(editorSource, /\{ dark: theme === 'dark' \}/);
  assert.match(editorSource, /themeComp\.current\.of\(\[buildBrandTheme\(theme\), syntaxHighlighting\(brandHighlightStyle\)\]\)/);
  assert.match(editorSource, /themeComp\.current\.reconfigure\(\[buildBrandTheme\(theme\), syntaxHighlighting\(brandHighlightStyle\)\]\)/);
  assert.match(editorSource, /overflow-hidden bg-background/);
});

test('Base UI controls and dialogs consume the shared token palette', () => {
  const surfaces = {
    'src/components/WelcomeScreen.tsx': /hover:text-primary/,
    'src/components/Settings.tsx': /aria-\[current=page\]:bg-secondary/,
    'src/components/GlobalSearch.tsx': /bg-ring\/25/,
    'src/components/ui/ShortcutRecorder.tsx': /border-primary text-primary ring-2 ring-primary\/25/,
    'src/components/ui/FocusSafeMenuItem.tsx': /bg-destructive\/10/,
    'src/components/ui/button.tsx': /bg-primary text-primary-foreground/,
    'src/components/ui/input.tsx': /border-input/,
    'src/components/ui/select.tsx': /bg-popover/,
    'src/components/ui/switch.tsx': /data-\[checked\]:bg-primary/,
    'src/components/ui/slider.tsx': /bg-primary/,
    'src/components/ui/dialog.tsx': /bg-\[var\(--scrim\)\][\s\S]*?bg-popover[\s\S]*?shadow-\[var\(--floating-shadow\)\]/,
    'src/components/ui/dropdown-menu.tsx': /bg-popover[\s\S]*?shadow-\[var\(--floating-shadow\)\]/,
  };
  for (const [path, expected] of Object.entries(surfaces)) {
    assert.match(read(path), expected, path);
  }
  for (const name of ['DefaultFolder', 'NewFile', 'RenamePath', 'SaveChanges']) {
    assert.match(read(`src/components/${name}Dialog.tsx`), /variant="default"/, name);
  }
});

test('Motion Spec v1 is wired into overlays, switch, save pulse, and reduced motion', () => {
  const dialog = read('src/components/ui/dialog.tsx');
  assert.match(dialog, /Backdrop[\s\S]*?animate-fade-in/);
  assert.match(dialog, /animate-dialog-in/);
  assert.doesNotMatch(dialog, /backdrop-blur/);
  const switchSource = read('src/components/ui/switch.tsx');
  assert.match(switchSource, /duration-\[140ms\] ease-\[var\(--ease-spring\)\]/);
  assert.match(switchSource, /duration-\[var\(--motion-base\)\]/);
  assert.match(read('src/components/ui/Tooltip.tsx'), /animate-fade-in/);
  assert.match(read('src/editor/searchPanel.tsx'), /animate-dialog-in/);
  const deleteDialog = read('src/components/DeletePathDialog.tsx');
  assert.match(deleteDialog, /MOTION_TOKENS\['motion-hold'\]/);
  assert.match(deleteDialog, /duration-\[var\(--motion-hold\)\]/);
  assert.match(deleteDialog, /animate-hold-shake/);
  assert.match(deleteDialog, /duration-\[180ms\]/);
  const animations = new Set();
  for (const file of sourceFiles('src')) {
    if (!/\.(tsx?)$/.test(file)) continue;
    for (const match of read(file).matchAll(/\banimate-(spin|save-pulse|hold-shake|dialog-in|fade-in|pulse|bounce|ping)\b/g)) {
      animations.add(match[1]);
    }
  }
  assert.deepEqual([...animations].sort(), ['dialog-in', 'fade-in', 'hold-shake', 'save-pulse', 'spin']);
});
