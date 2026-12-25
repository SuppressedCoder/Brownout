/** What the pages show while no log is open: how to open some, and example matches to look around with. */
import { sessionStore } from '../state/session';
import { useStore } from '../state/store';
import { loadDemo } from '../lib/files';
import { runAction } from '../lib/actions';
import { Icon } from './Icon';
import { Btn, Info } from './PageParts';

export function StartPage() {
  const loading = useStore(sessionStore, (s) => s.loadingItems.length);
  return (
    <main className="page start-page scroll" data-testid="start-page">
      <div>
        <header className="page-head">
          <h1>{loading ? 'Reading the logs…' : 'Open match logs'}</h1>
          {!loading && <Info>The .wpilog files your robot code writes, from the roboRIO or its USB stick. Open several to compare matches.</Info>}
        </header>
        <div className="drop-box">
          <Icon name="download" size={28} />
          <span>Drop .wpilog files here</span>
          <Btn icon="folder" onClick={() => runAction('open')} testId="start-open">
            Open logs
          </Btn>
        </div>
        <div className="start-row">
          <strong>Example matches</strong>
          <Btn onClick={() => void loadDemo()} testId="start-demo">
            Open them
          </Btn>
        </div>
      </div>
    </main>
  );
}
