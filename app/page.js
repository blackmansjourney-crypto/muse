import Link from 'next/link';
import { Powered, Return } from '@/components/ui';

export default function Home() {
  return (
    <main className="screen">
      <video className="herovid" autoPlay muted loop playsInline preload="auto" poster="/demo/chicha.jpg" aria-hidden="true">
        <source src="/hero.mp4" type="video/mp4" />
      </video>
      <div className="heroshade" aria-hidden="true" />
      <div className="row cap over"><span>Muse</span><span className="dim">Est. DC</span></div>
      <div className="grow" />
      <div className="col over">
        <div className="rule" />
        <h1 className="display in">Caught<br /><em>tonight.</em></h1>
        <p className="soft in2" style={{ margin: 0, maxWidth: 300 }}>
          Photos from the night, on your phone before you leave. Scan the code your photographer or venue gives you.
        </p>
        <Return className="btn" />
        <Link href="/studio" className="btn2 in3">Photographer sign in</Link>
        <Powered />
      </div>
    </main>
  );
}
