export default function ComingSoon({ title, phase }: { title: string; phase: number }) {
  return (
    <div className="flex flex-col items-center justify-center h-full text-center text-gray-400 gap-2">
      <div className="text-lg font-semibold text-gray-500">{title}</div>
      <div className="text-sm">Scheduled for build Phase {phase}. Not yet implemented — no fake data shown.</div>
    </div>
  );
}
