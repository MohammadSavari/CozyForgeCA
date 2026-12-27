'use client';

export default function ErrorPage() {
  return (
    <section className="card" role="alert">
      <h1>Something went wrong</h1>
      <p>Please try again in a moment.</p>
      {/* A full reload, because the data has to be loaded again on the server. */}
      <div><button className="button" type="button" onClick={() => window.location.reload()}>Try again</button></div>
    </section>
  );
}
