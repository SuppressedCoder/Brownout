/**
 * The pages of the app, in the order the left column lists them. A page is
 * named by the question it answers; the name here is the only one, used by
 * the left column, the window title and the workbench's own title.
 */
import type { AppView } from '../state/session';
import type { IconName } from './icons';

export interface Page {
  view: AppView;
  name: string;
  icon: IconName;
  /** The action that opens it (its shortcut is the column's tooltip). */
  action: string;
  testId: string;
  /** Answers a question about the open matches; the others are tools and come after a divider. */
  question: boolean;
}

export const PAGES: Page[] = [
  { view: 'happened', name: 'What happened?', icon: 'info', action: 'viewHappened', testId: 'view-happened', question: true },
  { view: 'power', name: 'Was power OK?', icon: 'power', action: 'viewPower', testId: 'power-btn', question: true },
  { view: 'video', name: 'What was it doing?', icon: 'play', action: 'viewVideo', testId: 'view-video', question: true },
  { view: 'panels', name: 'Workbench', icon: 'blocks', action: 'viewPanels', testId: 'view-panels', question: false },
  { view: 'robot', name: 'Robot setup', icon: 'robot', action: 'viewRobot', testId: 'view-robot', question: false },
];

export const pageOf = (view: AppView): Page => PAGES.find((p) => p.view === view) ?? PAGES[0];

/** The pages drawn in the page layout (one column of answers over the short timeline). */
export const isAnswerPage = (view: AppView): boolean => view === 'happened' || view === 'power';
