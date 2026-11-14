import { Icon, type IconName } from './Icon';

/** Placeholder card for screens built in later phases. */
export default function ComingSoon({ title, icon, phase, children }: { title: string; icon: IconName; phase: number; children?: React.ReactNode }) {
  return (
    <div className="page">
      <h1 className="h1 flex items-center gap-3">
        <span className="rounded-xl bg-brand-50 p-2 text-brand-700">
          <Icon name={icon} className="h-7 w-7" />
        </span>
        {title}
      </h1>
      {children}
      <div className="card mt-6 border-dashed text-slate-600">এই অংশটি ধাপ {phase.toLocaleString('bn-BD')}-এ তৈরি হবে।</div>
    </div>
  );
}
