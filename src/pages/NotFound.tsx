import { Link } from "react-router-dom";

export function NotFound({ what = "page" }: { what?: string }) {
  return (
    <div className="py-16 text-center">
      <h1 className="text-lg font-semibold">This {what} could not be found</h1>
      <p className="mt-1 text-sm text-stone-500">It may have been removed, or the demo data was reset.</p>
      <Link to="/" className="mt-4 inline-block text-sm font-medium text-accent hover:underline">
        Back to Today
      </Link>
    </div>
  );
}
