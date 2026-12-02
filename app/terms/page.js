import Link from 'next/link';
import { Powered } from '@/components/ui';

export const metadata = { title: 'Terms · MUSE' };

export default function Terms() {
  return (
    <main className="screen wide">
      <div className="row cap"><Link href="/" style={{ color: 'inherit' }}>Muse</Link><span className="dim">Terms · 2 Dec 2026</span></div>
      <div className="hair" />
      <h2 className="display">Terms of<br /><em>use.</em></h2>
      <div className="prose">
        <p>MUSE is a photo delivery service operated by ATCHÉ. A photographer working at a venue takes your photo with your agreement and delivers it to a private page on your phone. These terms cover that service.</p>
        <h3>Saying yes</h3>
        <ul>
          <li>You are photographed only after you tap yes. By tapping yes you confirm you meet the venue&rsquo;s minimum age and agree to be photographed by the named photographer that night.</li>
          <li>We record the time you agreed and which version of these terms was shown.</li>
          <li>You can change your mind at any time. Use Data in your gallery to delete your photos and details, or use Remove a photo.</li>
        </ul>
        <h3>Your gallery</h3>
        <ul>
          <li>Your gallery is private to your link. Anyone you give the link to can open it, so share it with care.</li>
          <li>Previews carry a watermark. Photos you buy, or that the venue pays for, download clean at full quality.</li>
          <li>Galleries close 7 days after your last photo arrives. Photos are then deleted. Save what you have bought before then.</li>
        </ul>
        <h3>Prices, payment and refunds</h3>
        <ul>
          <li>Prices are shown before you pay. Payment is taken by Stripe. MUSE never sees or stores your card number.</li>
          <li>If you pay before being photographed and no photos reach your gallery within 90 minutes, you are refunded in full automatically.</li>
          <li>Because photos are delivered digitally the moment you pay, other sales are final. If something is wrong with a photo you bought, message your photographer from the gallery within 7 days and we will fix it or refund it.</li>
        </ul>
        <h3>What you can do with your photos</h3>
        <ul>
          <li>Photos you buy or are given are yours to keep, post and print for personal use.</li>
          <li>The photographer keeps the copyright. Commercial use needs the photographer&rsquo;s written permission.</li>
          <li>MUSE does not publish your gallery photos anywhere. They are reachable only through your private link.</li>
        </ul>
        <h3>The assistant</h3>
        <p>Quick questions in your gallery may be answered by an AI assistant, always labelled as such. Your photographer can see the conversation and has the final word.</p>
        <h3>The fine print</h3>
        <ul>
          <li>The service is provided as it is. We work hard to deliver every photo, but a night out is unpredictable and we cannot promise a particular photo or result.</li>
          <li>To the extent the law allows, our liability to you is limited to what you paid us.</li>
          <li>These terms are governed by the laws of the District of Columbia.</li>
        </ul>
        <h3>Contact</h3>
        <p>ATCHÉ · xavier@atcheofficial.com</p>
      </div>
      <div className="grow" />
      <Powered />
    </main>
  );
}
