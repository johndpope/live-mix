// The elements in the JSX of React 19, for `tsc --strict`. A line under `@ts-expect-error` must be
// refused. Only read by the compiler.
import 'pro-ui/react';
import type { ProDialog, ProKnob, ProTimeline } from 'pro-ui/react';
import { useEffect, useRef, useState } from 'react';

interface Clip { id: string; label: string; start: number; end: number; peaks: number[] }
export function Cut({ clips, onClips }: { clips: Clip[]; onClips(clips: Clip[]): void }) {
  const timeline = useRef<ProTimeline>(null), dialog = useRef<ProDialog>(null), [value, setValue] = useState(40);
  useEffect(() => { timeline.current?.fit(); }, []);
  return (
    <main data-pro-controlled="">
      <pro-knob label="Cutoff" min={20} max={20000} taper="log" unit="Hz" value={value} hide-label onInput={(e) => setValue(e.currentTarget.value)} onChange={(e) => { e.nativeEvent.detail.from?.toFixed(); }} onrefused={(e) => e.detail.why.trim()} ongrab={(e) => e.detail.value} />
      <pro-slider label="Range" low={10} high={40} onInput={(e) => { const v = e.nativeEvent.detail.value; if (typeof v === 'object') v.low.toFixed(); }} />
      <pro-select label="Rate" value="25" onChange={(e) => e.nativeEvent.detail.to?.trim()}><option value="25">25</option></pro-select>
      <pro-timeline ref={timeline} length={60} rangeStart={3} snap={false} follow="off" onseek={(e) => e.detail.time} onremove={(e) => onClips(clips.filter((c) => !e.detail.clips.some((x) => x.id === c.id)))}>
        <pro-lane label="Picture">{clips.map((c) => <pro-clip key={c.id} id={c.id} label={c.label} start={c.start} end={c.end} peaks={c.peaks} fade-in={0.5} color={2} />)}</pro-lane>
      </pro-timeline>
      <pro-tabs value="a" onclose-tab={(e) => { if (e.detail.value === 'a') e.preventDefault(); }}><div data-label="A">A</div></pro-tabs>
      <pro-button data-pro-opens="d" kind="first" className="mine" style={{ marginTop: 8 }} onClick={() => dialog.current?.show()}>Open</pro-button>
      <pro-dialog id="d" ref={dialog} heading="A question" onclosed={(e) => e.detail.how === 'button'}><pro-button slot="foot" data-pro-close="yes">Yes</pro-button></pro-dialog>
      {/* @ts-expect-error */}
      <pro-knob vaule={3} />
      {/* @ts-expect-error */}
      <pro-knob taper="curve" />
      {/* @ts-expect-error */}
      <pro-knob onrefused={(e) => e.detail.because} />
    </main>
  );
}
export const plain = (knob: ProKnob) => knob.value;
