import { render } from 'solid-js/web';
import './styles.css';
import App from './App';
import { store } from './store';
import { overlayController } from './components/OverlayStage';
import { exportBoard } from './lib/boardExport';

const splash = document.getElementById('boot-splash');
if (splash) splash.remove();

// 调试 / 自动化验证钩子（不影响正常使用）
(window as unknown as { __LZ?: unknown }).__LZ = { store, overlay: overlayController, exportBoard };

// 先用内置示例同步渲染，再从本机数据库后台水合用户存档
render(() => <App />, document.getElementById('root')!);
void store.bootstrap();
