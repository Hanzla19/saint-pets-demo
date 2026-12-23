import Button from '../components/Button';

export default function NotFound() {
  return (
    <section className="grid min-h-[70vh] place-items-center px-4 pt-28 text-center">
      <div>
        <h1 className="text-5xl font-semibold">That page wandered off</h1>
        <p className="mt-4 text-lg text-charcoal/80">The page you were looking for doesn&rsquo;t exist or has moved.</p>
        <Button to="/" className="mt-8">Back to home</Button>
      </div>
    </section>
  );
}
