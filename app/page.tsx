import { FundExperience } from "./components/FundExperience";

const principles = [
  {
    number: "01",
    title: "Business quality",
    copy: "We look for durable economics, defensible market positions, and management teams that allocate capital with care.",
  },
  {
    number: "02",
    title: "Valuation discipline",
    copy: "A strong business is not automatically a strong investment. Price, expectations, and prospective returns remain inseparable.",
  },
  {
    number: "03",
    title: "Concentrated ownership",
    copy: "Conviction is expressed through a focused portfolio, sized deliberately and monitored as an owner would monitor a business.",
  },
  {
    number: "04",
    title: "Patient capital",
    copy: "We favor long compounding runways and accept cash as a valid position when opportunity is scarce or uncertainty is mispriced.",
  },
];

export default function Home() {
  return (
    <main>
      <header className="site-header">
        <a className="header-mark" href="#top" aria-label="Chapel and Vale, home">
          Chapel <span>&amp;</span> Vale
        </a>
        <nav className="site-nav" aria-label="Primary navigation">
          <a href="#performance">Performance</a>
          <a href="#portfolio">Portfolio</a>
          <a href="#approach">Approach</a>
          <a href="#about">About</a>
        </nav>
      </header>

      <section className="hero" id="top">
        <div className="hero-kicker reveal">Public equity research · New York</div>
        <div className="hero-rule reveal" />
        <div className="hero-grid">
          <div>
            <h1 className="hero-wordmark reveal">
              Chapel <i>&amp;</i> Vale
            </h1>
            <p className="hero-statement reveal">
              Concentrated investment in
              <br /> exceptional public businesses.
            </p>
          </div>
          <p className="hero-note reveal">
            An independent investment research project grounded in fundamental
            analysis, valuation discipline, and the long-term ownership of
            businesses.
          </p>
        </div>
        <div className="hero-index" aria-hidden="true">
          <span>Research</span><span>Ownership</span><span>Discipline</span>
        </div>
      </section>

      <FundExperience />

      <section className="approach section-shell" id="approach">
        <div className="section-intro">
          <p className="eyebrow">Investment approach</p>
          <h2>Fewer decisions.<br />Deeper understanding.</h2>
          <p className="section-deck">
            Chapel &amp; Vale is built around a simple premise: rigorous analysis
            of a select group of businesses can be more valuable than broad,
            shallow coverage.
          </p>
        </div>
        <div className="principles">
          {principles.map((principle) => (
            <article className="principle" key={principle.number}>
              <span>{principle.number}</span>
              <h3>{principle.title}</h3>
              <p>{principle.copy}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="about section-shell" id="about">
        <div className="about-title">
          <p className="eyebrow light">About Chapel &amp; Vale</p>
          <h2>Research before<br />activity.</h2>
        </div>
        <div className="about-copy">
          <p className="about-lead">
            Chapel &amp; Vale is an independent investment research project built
            around fundamental analysis and concentrated ownership of public
            businesses.
          </p>
          <p>
            The current portfolio is intentionally modest. Its purpose is to
            develop a clear, accountable record of investment decisions while
            refining a durable research process over time.
          </p>
          <p>
            We do not manage outside capital, and the record shown here is not
            audited. The work is published in the interest of transparency,
            discipline, and better decision-making.
          </p>
        </div>
      </section>

      <footer className="footer">
        <div className="footer-top">
          <div className="footer-mark">Chapel <span>&amp;</span> Vale</div>
          <p>Concentrated public equity research.</p>
        </div>
        <div className="footer-bottom">
          <p>© 2026 Chapel &amp; Vale</p>
          <p className="disclaimer">
            For informational and research purposes only. Nothing on this site
            constitutes investment advice, an offer, or a solicitation. Chapel
            &amp; Vale does not currently manage outside capital. Performance is
            unaudited, may reflect a small portfolio, and is not indicative of
            future results.
          </p>
        </div>
      </footer>
    </main>
  );
}
