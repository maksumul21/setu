import type { Metadata } from 'next';
import ComingSoon from '@/components/ComingSoon';

export const metadata: Metadata = { title: 'ডেমো ফোন' };

export default function DemoPhone() {
  return <ComingSoon title="ডেমো ফোন (SMS)" icon="phone" phase={3} />;
}
