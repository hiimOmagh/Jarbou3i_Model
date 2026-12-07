import fs from 'node:fs';

const fail = (message) => {
  console.error(`Accessibility static check failed: ${message}`);
  process.exit(1);
};

const index = fs.readFileSync('index.html', 'utf8');
const app = fs.readFileSync('src/app.js', 'utf8');
const styles = fs.readFileSync('src/styles.css', 'utf8');
const featureFiles = [
  'src/features/phase-ask.js',
  'src/features/phase-explore.js',
  'src/features/phase-export.js',
  'src/features/mvp-dialogs.js',
  'src/features/svg-connections.js',
].map((f) => fs.readFileSync(f, 'utf8')).join('\n');
const html = `${index}\n${app}\n${featureFiles}`;

const relativeLuminance = (hex) => {
  const channels = hex.match(/[a-f\d]{2}/gi)?.map((channel) => Number.parseInt(channel, 16) / 255);
  if (!channels || channels.length !== 3) fail(`invalid color token: ${hex}`);
  const linear = channels.map((channel) => (
    channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4
  ));
  return (0.2126 * linear[0]) + (0.7152 * linear[1]) + (0.0722 * linear[2]);
};

const contrastRatio = (foreground, background) => {
  const foregroundLuminance = relativeLuminance(foreground);
  const backgroundLuminance = relativeLuminance(background);
  const lighter = Math.max(foregroundLuminance, backgroundLuminance);
  const darker = Math.min(foregroundLuminance, backgroundLuminance);
  return (lighter + 0.05) / (darker + 0.05);
};

const legacyTokens = styles.match(/:root\s*\{([\s\S]*?)\}/)?.[1] || '';
if (!/--muted:\s*var\(--j-fg-muted\)/.test(legacyTokens) || !/--surface-soft:\s*var\(--j-panel-2\)/.test(legacyTokens)) {
  fail('muted text and soft surfaces must follow the kernel tokens --j-fg-muted and --j-panel-2');
}
const kernel = fs.readFileSync('src/ui/kernel.css', 'utf8');
const themes = {
  dark: kernel.match(/:root\s*\{([\s\S]*?)\}/)?.[1] || '',
  light: kernel.match(/:root\[data-theme="light"\]\s*\{([\s\S]*?)\}/)?.[1] || '',
};
for (const [theme, block] of Object.entries(themes)) {
  const muted = block.match(/--j-fg-muted:\s*(#[a-f\d]{6})/i)?.[1];
  const softSurface = block.match(/--j-panel-2:\s*(#[a-f\d]{6})/i)?.[1];
  if (!muted || !softSurface) fail(`${theme}-theme muted and soft-surface kernel tokens must use explicit hex colors`);
  const mutedOnSoftContrast = contrastRatio(muted, softSurface);
  if (mutedOnSoftContrast < 4.75) {
    fail(`${theme}-theme muted text needs a 4.75:1 safety margin on soft surfaces; found ${mutedOnSoftContrast.toFixed(2)}:1`);
  }
}

if (!/<html[^>]+lang="ar"[^>]+dir="rtl"/.test(index)) fail('root html must define initial lang and dir');
if (!index.includes('name="viewport"')) fail('viewport meta tag missing');
if (!index.includes('aria-live="polite"')) fail('aria-live region missing');
if (!index.includes('<dialog class="j-dialog"')) fail('native <dialog> element missing');
if (!index.includes('aria-labelledby="inspTitle"') || !index.includes('aria-labelledby="repairTitle"') || !index.includes('aria-labelledby="councilTitle"')) {
  fail('native dialog labelling missing');
}
// A <header> inside a dialog is a second banner landmark.
index.split('<dialog').slice(1).forEach((dialog) => {
  if (dialog.split('</dialog>')[0].includes('<header')) fail('a dialog head must be a <div>, not a <header> landmark');
});
if (!app.includes('aria-current", "step"')) fail('phase rail must mark current step');
if (!index.includes('aria-controls') || !featureFiles.includes('aria-controls')) fail('tabs and menus need aria-controls');
if (!index.includes('aria-expanded')) fail('menu button needs aria-expanded');
if (!index.includes('role="radiogroup"') || !index.includes('role="radio"')) fail('segmented controls need radio semantics');
if (!index.includes('aria-checked="true"')) fail('segmented controls need checked state');
if (!index.includes('tabindex="-1"')) fail('segmented controls need roving tabindex');
if (!featureFiles.includes('shell.inert = true')) fail('dialogs must apply inert to the app shell');
if (!app.includes('function bindRadioGroupKeyboard(')) fail('radio groups need arrow-key behavior');

const imgTags = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
for (const tag of imgTags) {
  if (!/\balt="[^"]*"/.test(tag)) fail(`image without alt attribute: ${tag}`);
}

const buttonTags = [...html.matchAll(/<button\b[^>]*>/g)].map((m) => m[0]);
for (const tag of buttonTags) {
  if (!/\btype="button"/.test(tag)) fail(`button without explicit type=button: ${tag}`);
}

const inspectorShell = fs.readFileSync('src/reference-ui.js', 'utf8').match(/rootElement\.innerHTML = `([^`]*)`/)?.[1] || '';
if (!/id="referenceInspector" role="dialog"/.test(inspectorShell)) fail('reference inspector dialog shell not found');
if (/<(aside|header|footer)\b/.test(inspectorShell)) fail('reference inspector dialog must not contain landmark elements');
if (!/\.srOnly/.test(styles)) fail('screen-reader utility class missing');
if (!/:focus-visible/.test(styles)) fail('focus-visible styling missing');

console.log('Accessibility static checks passed.');
process.exit(0);
