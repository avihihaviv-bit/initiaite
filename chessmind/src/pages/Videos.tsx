import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { ExternalLink, PlayCircle, CheckCircle2, X } from 'lucide-react';
import { VIDEOS, type Video, type VideoTopic } from '../data/videos';
import { lessonById } from '../data/lessons';
import { Button, Badge, PageHeader, Tabs, Notice } from '../components/ui';
import { useProgress } from '../store/progress';
import { checkVideos } from '../lib/api';

const TOPICS: ('All' | VideoTopic)[] = ['All', 'Beginner lessons', 'Tactics', 'Opening tutorials', 'Strategy', 'Endgames', 'Famous games', 'Grandmaster analysis'];
type Diff = 'all' | Video['difficulty'];

export default function Videos() {
  const [topic, setTopic] = useState<'All' | VideoTopic>('All');
  const [diff, setDiff] = useState<Diff>('all');
  const [open, setOpen] = useState<Video | null>(null);
  const [status, setStatus] = useState<Record<string, { ok: boolean | null }>>({});
  const watched = useProgress((s) => s.videosWatched);
  useEffect(() => { checkVideos(VIDEOS.map((v) => v.youtubeId)).then(setStatus); }, []);
  const list = useMemo(() => VIDEOS.filter((v) => (topic === 'All' || v.topic === topic) && (diff === 'all' || v.difficulty === diff)), [topic, diff]);
  const checked = Object.keys(status).length > 0;

  return (
    <div>
      <PageHeader eyebrow="Video library" title="Learn from chess educators" subtitle="Hand-picked lessons hosted on YouTube, organised by topic and difficulty. Videos play in YouTube's own player." />
      <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
        {TOPICS.map((t) => <button key={t} onClick={() => setTopic(t)} className={clsx('chip shrink-0', topic === t && '!border-jade-500 !bg-jade-500/15 !text-white')}>{t}</button>)}
      </div>
      <Tabs className="mb-5" value={diff} onChange={setDiff} items={[{ value: 'all', label: 'All levels' }, { value: 'Beginner', label: 'Beginner' }, { value: 'Intermediate', label: 'Intermediate' }, { value: 'Advanced', label: 'Advanced' }]} />
      {!checked && <Notice tone="info" className="mb-4">Video availability is checked through the ChessMind backend (YouTube oEmbed). It isn't reachable here, so links are listed as curated; if one has been removed from YouTube, it will say so on YouTube.</Notice>}
      {!list.length && <p className="text-sm text-ink-300">No videos for this filter yet.</p>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((v) => {
          const st = status[v.youtubeId];
          const lesson = v.relatedLesson ? lessonById(v.relatedLesson) : undefined;
          return (
            <div key={v.id} className="card flex flex-col overflow-hidden">
              <button onClick={() => setOpen(v)} className="group relative grid aspect-video place-items-center bg-gradient-to-br from-ink-800 to-ink-900 text-start" aria-label={`Play ${v.title}`}>
                <div className="absolute inset-0 bg-grid opacity-40" />
                <PlayCircle className="relative h-12 w-12 text-jade-400 transition group-hover:scale-110" />
                <span className="absolute bottom-2 left-3 text-[11px] text-ink-300">YouTube · {v.presenter ?? 'chess educator'}</span>
                {watched[v.id] && <span className="absolute right-2 top-2"><Badge tone="green"><CheckCircle2 className="h-3 w-3" />Watched</Badge></span>}
              </button>
              <div className="flex flex-1 flex-col p-4">
                <div className="flex flex-wrap gap-1.5"><Badge>{v.topic}</Badge><Badge tone={v.difficulty === 'Beginner' ? 'green' : v.difficulty === 'Intermediate' ? 'blue' : 'yellow'}>{v.difficulty}</Badge>
                  {st?.ok === false && <Badge tone="red">Unavailable</Badge>}{st?.ok === true && <Badge tone="green">Available</Badge>}</div>
                <div className="mt-2 font-medium text-white">{v.title}</div>
                <p className="mt-1 text-sm text-ink-300">{v.description}</p>
                <div className="mt-3 label">You will learn</div>
                <ul className="mt-1 flex-1 space-y-0.5 text-xs text-ink-200">{v.objectives.map((o) => <li key={o}>• {o}</li>)}</ul>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => setOpen(v)} icon={<PlayCircle className="h-3.5 w-3.5" />}>Watch</Button>
                  {lesson && <Button size="sm" variant="ghost" to={`/academy/${lesson.id}`}>Lesson: {lesson.title}</Button>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {open && <Player v={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Player({ v, onClose }: { v: Video; onClose: () => void }) {
  const watched = useProgress((s) => Boolean(s.videosWatched[v.id]));
  const url = `https://www.youtube.com/watch?v=${v.youtubeId}`;
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4 backdrop-blur-sm" onClick={onClose} role="dialog" aria-modal="true" aria-label={v.title}>
      <div className="card w-full max-w-3xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="relative aspect-video bg-black">
          <iframe className="absolute inset-0 h-full w-full" src={`https://www.youtube-nocookie.com/embed/${v.youtubeId}?rel=0`} title={v.title}
            allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
        </div>
        <div className="space-y-3 p-4">
          <div className="flex items-start justify-between gap-3">
            <div><div className="font-medium text-white">{v.title}</div><div className="text-xs text-ink-400">{v.presenter ?? 'YouTube'} · {v.topic} · {v.difficulty}</div></div>
            <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-ink-300 hover:bg-ink-800 hover:text-white"><X className="h-5 w-5" /></button>
          </div>
          <p className="text-xs text-ink-400">If the player stays blank (some hosts block embedded players), open the video directly on YouTube.</p>
          <div className="flex flex-wrap gap-2">
            <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-ink-600 bg-ink-800 px-3 text-xs font-medium text-ink-100 hover:bg-ink-700"><ExternalLink className="h-3.5 w-3.5" />Watch on YouTube</a>
            <Button size="sm" variant={watched ? 'secondary' : 'primary'} disabled={watched} onClick={() => useProgress.getState().markVideo(v.id, v.title)}>{watched ? 'Marked as watched ✓' : 'Mark as watched'}</Button>
            {v.relatedLesson && <Link to={`/academy/${v.relatedLesson}`} className="inline-flex h-8 items-center px-2 text-xs text-jade-300 hover:underline">Related lesson →</Link>}
          </div>
        </div>
      </div>
    </div>
  );
}
