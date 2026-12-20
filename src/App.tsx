import { CapabilitySections } from './components/CapabilitySections'
import { Faq } from './components/Faq'
import { Footer } from './components/Footer'
import { Hero } from './components/Hero'
import { MacSection } from './components/MacSection'
import { Navigation } from './components/Navigation'
import { ProductDemo } from './components/ProductDemo'
import { ReleaseNotes } from './components/ReleaseNotes'
import { Reveal } from './components/Reveal'
import { WorkflowStrip } from './components/WorkflowStrip'
import './styles.css'

export default function App() {
  return (
    <>
      <Navigation />
      <main>
        <section className="hero" id="top" aria-labelledby="hero-title">
          <Hero />
          <ProductDemo />
        </section>
        <Reveal><CapabilitySections /></Reveal>
        <Reveal><WorkflowStrip /></Reveal>
        <Reveal><MacSection /></Reveal>
        <Reveal><ReleaseNotes /></Reveal>
        <Reveal><Faq /></Reveal>
      </main>
      <Footer />
    </>
  )
}
