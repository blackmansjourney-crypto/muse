import Link from 'next/link';
import { Powered } from '@/components/ui';

export const metadata = { title: 'Privacy · MUSE' };

export default function Privacy() {
  return (
    <main className="screen wide">
      <div className="row cap"><Link href="/" style={{ color: 'inherit' }}>Muse</Link><span className="dim">Privacy · 2 Dec 2026</span></div>
      <div className="hair" />
      <h2 className="display">Your<br /><em>privacy.</em></h2>
      <div className="prose">
        <h3>What we hold</h3>
        <ul>
          <li>Your first name, phone number and, if you give it, your email.</li>
          <li>The photos taken of you, and an optional selfie if you add one so the photographer can find you.</li>
          <li>Where you said you were in the venue and what you said you were wearing, if you chose to tell us.</li>
          <li>Messages you send in your gallery, what you bought, and when you agreed to be photographed.</li>
        </ul>
        <h3>What we use it for</h3>
        <p>Delivering your gallery, letting the photographer find you, taking payment, and answering your questions. Nothing else.</p>
        <h3>What we do not do</h3>
        <ul>
          <li>We do not sell or rent your information.</li>
          <li>We do not use face recognition or any other biometric matching. Photos are matched to you by the code on your screen, not by your face.</li>
          <li>We do not add you to a marketing list. The venue does not receive your name or phone number.</li>
          <li>We do not use your photos to train AI.</li>
        </ul>
        <h3>Who else touches it</h3>
        <ul>
          <li>Supabase stores the data and photos. Vercel runs the site.</li>
          <li>Stripe takes payment. Card details go to Stripe, never to us.</li>
          <li>If switched on: Resend sends email, Twilio sends texts, and Anthropic powers the labelled AI assistant, which sees your messages and gallery facts but not your photos.</li>
        </ul>
        <h3>How long we keep it</h3>
        <p>Galleries close 7 days after your last photo arrives, and the photos, selfie and files are deleted the day after. Records of payments are kept as the law requires.</p>
        <h3>Your choices</h3>
        <ul>
          <li>Delete everything yourself, instantly, from Data in your gallery.</li>
          <li>Ask for a photo to come down, even if you were not the guest, from Remove a photo. We aim to respond within 24 hours.</li>
          <li>Reply STOP to any text to end texts.</li>
          <li>Email xavier@atcheofficial.com to see, correct or delete anything we hold about you.</li>
        </ul>
        <h3>Age</h3>
        <p>MUSE is for adults at venues with a minimum age. We do not knowingly photograph or hold data about anyone under 18.</p>
      </div>
      <div className="grow" />
      <Powered />
    </main>
  );
}
