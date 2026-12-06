import { Editor } from './editor';
import './ui/param-panel';
import type { ParamPanel } from './ui/param-panel';
import './ui/stats-panel';
import './ui/tool-bar';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const editor = new Editor(canvas);

const panel = document.querySelector('param-panel') as ParamPanel;
panel.setFields(editor.fields);

window.addEventListener('field-config-changed', (e) =>
  editor.applyConfig((e as CustomEvent<{ fieldId: string }>).detail.fieldId),
);
window.addEventListener('mode-changed', (e) =>
  editor.setMode((e as CustomEvent<{ mode: Parameters<Editor['setMode']>[0] }>).detail.mode),
);
window.addEventListener('view-changed', (e) =>
  editor.setView((e as CustomEvent<{ view: 'persp' | 'top' }>).detail.view),
);
window.addEventListener('field-selected', (e) =>
  editor.setSelectedField((e as CustomEvent<{ fieldId: string }>).detail.fieldId),
);

editor.setSelectedField(editor.fields[0].id);
editor.emitStats();

(window as unknown as { __editor: Editor }).__editor = editor;
