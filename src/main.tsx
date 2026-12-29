import { createRoot } from 'react-dom/client';
import './styles.css';
import { capturePageSrc } from './snapshot';
import { browserBoot, browserHost, isApp, isMac } from './host';
import TripView from './TripView';
import Shell from './Shell';

// 그리기 전에 떠 둬야 저장할 때 깨끗한 틀을 씀
const pageSrc = capturePageSrc();
document.getElementById('snap')?.remove();
document.documentElement.classList.toggle('mac', isMac);
document.documentElement.classList.toggle('app', isApp);

const root = createRoot(document.getElementById('root')!);
if (isApp) root.render(<Shell pageSrc={pageSrc} />);
else {
  const { initial, unsaved } = browserBoot();
  root.render(<TripView initial={initial} unsaved={unsaved} host={browserHost()} pageSrc={pageSrc} />);
}
