const STEPS = [
  ["Add the person", "Use a clear photo with the body facing the camera and the area to dress in view."],
  ["Add the clothing", "Use a product photo on a plain background, with the whole item visible."],
  ["Generate the look", "Both photos are sent for composition. Download the result or compare it with the originals."],
];

export function Workflow() {
  return (
    <section id="workflow" aria-labelledby="workflow-title" className="mt-20 scroll-mt-8 md:mt-28">
      <h2 id="workflow-title" className="mb-6 text-3xl font-medium">Workflow</h2>
      <ol className="grid border-t border-ink md:grid-cols-3 md:gap-8">
        {STEPS.map(([title, text], i) => (
          <li key={title} className="border-b border-rule py-6 md:border-0">
            <h3 className="text-xl font-medium">{i + 1}. {title}</h3>
            <p className="mt-2 max-w-[40ch] leading-relaxed text-muted">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
