// The home screen's report form, and the CREATOR's inbox of what was sent.
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { t as tr } from '../i18n';
import { store } from '../model/store';
import { signIn, useCloud } from '../cloud/cloud';
import {
  deviceInfo,
  deviceSummary,
  draftProblems,
  isCreator,
  LIMIT,
  listFeedback,
  markRead,
  removeFeedback,
  sendFeedback,
  subscribeUnread,
  unreadCount,
  type Feedback,
  type FeedbackDraft,
  type FeedbackKind,
} from '../cloud/feedback';
import { ConfirmButton } from './parts';
import { at } from './Handle';
import { when } from './when';

export const useUnread = () => useSyncExternalStore(subscribeUnread, unreadCount);

/** What each field asks, by kind: a bug needs what happened and how to make it happen again,
 *  an idea what it is and what it is for. */
const FIELDS: Record<FeedbackKind, { title: string; what: [string, string]; how: [string, string]; expect?: [string, string] }> = {
  bug: {
    title: 'For example: the liquid is gone after moving a beaker',
    what: ['What happened', 'What you saw, with the apparatus and chemicals in it'],
    how: ['How to make it happen again', '1. Open a new experiment\n2. Place a 250 mL beaker\n3. ...'],
    expect: ['What should have happened', 'Optional'],
  },
  idea: {
    title: 'For example: titrate with a burette',
    what: ['The feature you want', 'What it should do, and how it would work on screen'],
    how: ['What you would use it for', 'The experiment or the moment it is needed in'],
  },
};

const empty = (kind: FeedbackKind): FeedbackDraft => ({ kind, title: '', what: '', how: '', expect: '' });
/** Kept while the menu is left and come back to, one per kind. */
const drafts: Record<FeedbackKind, FeedbackDraft> = { bug: empty('bug'), idea: empty('idea') };
let lastKind: FeedbackKind = 'bug';

/** A text box that grows with what is written in it. */
function Area(props: { value: string; onChange: (v: string) => void; placeholder: string; max: number; bad: boolean; rows?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [props.value]);
  return (
    <textarea
      ref={ref}
      className={'guide-in fb-in' + (props.bad ? ' bad' : '')}
      rows={props.rows ?? 3}
      value={props.value}
      maxLength={props.max}
      placeholder={tr(props.placeholder)}
      onChange={(e) => props.onChange(e.target.value)}
    />
  );
}

/** Characters still needed, or nothing once there are enough. */
function Need({ v, min, tried }: { v: string; min: number; tried: boolean }) {
  const n = v.trim().length;
  // said once writing has begun, or after a try to send: not over an empty form
  if (!min || n >= min || (!n && !tried)) return null;
  return <span className="dim need">{tr('{n} more characters', { n: min - n })}</span>;
}

export function FeedbackView() {
  const cloud = useCloud();
  const [kind, setKindState] = useState<FeedbackKind>(lastKind);
  const [draft, setDraftState] = useState<FeedbackDraft>(drafts[kind]);
  const [tried, setTried] = useState(false);
  const [sending, setSending] = useState(false);
  const setKind = (k: FeedbackKind) => {
    lastKind = k;
    setKindState(k);
    setDraftState(drafts[k]);
    setTried(false);
  };
  const set = (p: Partial<FeedbackDraft>) => {
    const next = { ...draft, ...p };
    drafts[kind] = next;
    setDraftState(next);
  };
  const problems = draftProblems(draft);
  const bad = (k: keyof typeof LIMIT) => tried && problems.includes(k);
  const f = FIELDS[kind];
  const send = async () => {
    setTried(true);
    if (problems.length) return;
    setSending(true);
    const ok = await sendFeedback(draft);
    setSending(false);
    if (!ok) return store.say(tr('Could not send. Try again'));
    drafts[kind] = empty(kind);
    setDraftState(drafts[kind]);
    setTried(false);
    store.say(tr('Sent'), true);
  };
  return (
    <section className="fb">
      <div className="mhead">
        <span className="htitle">{tr('Report a bug or suggest an update')}</span>
      </div>
      <div className="fbkind">
        {(['bug', 'idea'] as FeedbackKind[]).map((k) => (
          <button key={k} className={'tbtn' + (k === kind ? ' on' : '')} onClick={() => setKind(k)}>
            {tr(k === 'bug' ? 'Bug report' : 'Update suggestion')}
          </button>
        ))}
      </div>
      <label className="fbfield">
        <span className="fblabel">{tr('Title')}</span>
        <input
          className={'num name-in fb-title' + (bad('title') ? ' bad' : '')}
          value={draft.title}
          maxLength={LIMIT.title[1]}
          placeholder={tr(f.title)}
          onChange={(e) => set({ title: e.target.value })}
        />
        <Need v={draft.title} min={LIMIT.title[0]} tried={tried} />
      </label>
      <label className="fbfield">
        <span className="fblabel">{tr(f.what[0])}</span>
        <Area value={draft.what} onChange={(v) => set({ what: v })} placeholder={f.what[1]} max={LIMIT.what[1]} bad={bad('what')} />
        <Need v={draft.what} min={LIMIT.what[0]} tried={tried} />
      </label>
      <label className="fbfield">
        <span className="fblabel">{tr(f.how[0])}</span>
        <Area value={draft.how} onChange={(v) => set({ how: v })} placeholder={f.how[1]} max={LIMIT.how[1]} bad={bad('how')} rows={kind === 'bug' ? 4 : 3} />
        <Need v={draft.how} min={LIMIT.how[0]} tried={tried} />
      </label>
      {f.expect && (
        <label className="fbfield">
          <span className="fblabel">{tr(f.expect[0])}</span>
          <Area value={draft.expect} onChange={(v) => set({ expect: v })} placeholder={f.expect[1]} max={LIMIT.expect[1]} bad={false} rows={2} />
        </label>
      )}
      <div className="fbenv dim">
        <span>{tr('Sent with it')}</span>
        <span className="fbenvv" title={deviceInfo()}>
          {deviceSummary(tr)}
        </span>
      </div>
      <div className="fbsend">
        {cloud.user ? (
          <button className="tbtn primary" disabled={sending} onClick={send}>
            {tr(sending ? 'Sending' : 'Send')}
          </button>
        ) : (
          <>
            <button
              className="tbtn primary"
              disabled={cloud.checking}
              onClick={async () => {
                if (!(await signIn())) store.say(tr('Sign in did not finish'));
              }}
            >
              {tr('Sign in to send')}
            </button>
            <span className="dim">{tr('What you wrote stays here')}</span>
          </>
        )}
      </div>
    </section>
  );
}

// ---- the CREATOR's inbox ----

type Filter = 'all' | 'unread' | FeedbackKind;

export function InboxView() {
  const cloud = useCloud();
  const [items, setItems] = useState<Feedback[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<string | null>(null);
  const creator = !!cloud.user && isCreator();
  useEffect(() => {
    if (!creator) return;
    let live = true;
    listFeedback().then(
      (f) => live && setItems(f),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [creator]);
  if (!creator) return null;
  const change = (id: string, p: Partial<Feedback>) => setItems((all) => all?.map((x) => (x.id === id ? { ...x, ...p } : x)) ?? null);
  const toggle = async (f: Feedback) => {
    const opening = open !== f.id;
    setOpen(opening ? f.id : null);
    // opened is read
    if (opening && !f.read && (await markRead(f.id, true))) change(f.id, { read: true });
  };
  const shown = (items ?? []).filter((f) => filter === 'all' || (filter === 'unread' ? !f.read : f.kind === filter));
  const count = (fl: Filter) => (items ?? []).filter((f) => fl === 'all' || (fl === 'unread' ? !f.read : f.kind === fl)).length;
  return (
    <section>
      <div className="mhead">
        <span className="htitle">{tr('Messages')}</span>
      </div>
      <div className="fbkind">
        {(
          [
            ['all', 'All'],
            ['unread', 'Unread'],
            ['bug', 'Bug reports'],
            ['idea', 'Update suggestions'],
          ] as [Filter, string][]
        ).map(([k, label]) => (
          <button key={k} className={'tbtn' + (k === filter ? ' on' : '')} onClick={() => setFilter(k)}>
            {tr(label)} <span className="dim">{count(k)}</span>
          </button>
        ))}
      </div>
      {failed ? (
        <p className="dim mnote">{tr('The list could not be loaded')}</p>
      ) : !items ? (
        <p className="dim mnote">{tr('Loading')}</p>
      ) : !shown.length ? (
        <p className="dim mnote">{tr('No messages')}</p>
      ) : (
        <div className="plist inbox">
          {shown.map((f) => (
            <div key={f.id} className={'msg' + (f.read ? '' : ' unread') + (open === f.id ? ' open' : '')}>
              <button className="msghead" onClick={() => toggle(f)}>
                <span className={'kind ' + f.kind}>{tr(f.kind === 'bug' ? 'Bug' : 'Idea')}</span>
                <span className="fit mtitle">{f.title}</span>
                <span className="dim mwho">{f.handle ? at(f.handle) : f.name}</span>
                <span className="dim mwhen">{f.at ? when(f.at) : ''}</span>
              </button>
              {open === f.id && (
                <div className="msgbody">
                  <div className="sub">{tr(FIELDS[f.kind].what[0])}</div>
                  <p>{f.what}</p>
                  <div className="sub">{tr(FIELDS[f.kind].how[0])}</div>
                  <p>{f.how}</p>
                  {f.kind === 'bug' && f.expect && (
                    <>
                      <div className="sub">{tr('What should have happened')}</div>
                      <p>{f.expect}</p>
                    </>
                  )}
                  <div className="sub">{tr('Sender')}</div>
                  <p className="dim">
                    {f.name}
                    {f.handle ? `  ${at(f.handle)}` : ''}
                  </p>
                  <div className="sub">{tr('Device')}</div>
                  <p className="dim fbenvv">{f.env}</p>
                  <div className="msgacts">
                    <button
                      className="tbtn"
                      onClick={async () => {
                        if (await markRead(f.id, !f.read)) change(f.id, { read: !f.read });
                        if (f.read) setOpen(null);
                      }}
                    >
                      {tr(f.read ? 'Mark unread' : 'Mark read')}
                    </button>
                    <ConfirmButton
                      always
                      icon="trash"
                      tip={tr('Delete')}
                      label={tr('Delete')}
                      onConfirm={async () => {
                        if (await removeFeedback(f.id, f.read)) setItems((all) => all?.filter((x) => x.id !== f.id) ?? null);
                        else store.say(tr('Could not delete'));
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/** The inbox's mark in the menu: how many are unread. */
export function UnreadMark() {
  const n = useUnread();
  return n ? <span className="unreadn">{n}</span> : null;
}
