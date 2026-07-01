import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col justify-center px-6 py-16">
      <div className="max-w-2xl space-y-6">
        <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-700">
          CareRoute
        </span>
        <div className="space-y-3">
          <h1 className="text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
            CareRoute
          </h1>
          <p className="text-lg text-emerald-700">
            Right care. Right place. Right time.
          </p>
          <p className="max-w-xl text-base leading-7 text-slate-600">
            Navigate symptoms, connect to nearby providers, and keep visit
            records in one secure healthcare workflow.
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700"
          >
            Continue as Patient
          </Link>
          <Link
            href="/provider/login"
            className="inline-flex items-center justify-center rounded-xl border border-emerald-200 bg-white px-5 py-3 text-sm font-semibold text-emerald-700 transition hover:border-emerald-300 hover:bg-emerald-50"
          >
            Continue as Provider
          </Link>
        </div>
      </div>
    </main>
  );
}
