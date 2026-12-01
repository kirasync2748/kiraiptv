import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  GripVertical,
  Keyboard,
  List,
  Maximize,
  Pause,
  PictureInPicture2,
  Play,
  RectangleHorizontal,
  RefreshCw,
  Settings2,
  Shield,
  ShieldCheck,
  Volume2,
  WifiOff,
} from "lucide-react";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import styles from "@/app/styles/pages/HelpPage.module.scss";

export const metadata: Metadata = {
  title: "Help & Player Guide",
  description:
    "Learn how to use KiraIPTV: player controls, keyboard shortcuts, stream sources, proxy failover, channel reordering, and troubleshooting tips.",
  alternates: {
    canonical: "/help",
  },
};

const contents = [
  { id: "quick-start", label: "Quick start" },
  { id: "player-controls", label: "Player controls" },
  { id: "shortcuts", label: "Keyboard shortcuts" },
  { id: "sources", label: "Sources & proxy" },
  { id: "find-channels", label: "Find & reorder channels" },
  { id: "verify", label: "Check stream health" },
  { id: "troubleshooting", label: "Troubleshooting" },
  { id: "privacy", label: "Privacy" },
];

const controls = [
  {
    icon: Play,
    name: "Play / Pause",
    detail: "Starts or pauses the live stream. Some browsers need one tap before sound plays.",
    keys: ["Space", "K"],
  },
  {
    icon: ChevronLeft,
    name: "Previous / Next channel",
    detail: "Jumps to the channel before or after the one on air, in your current order.",
    keys: [],
  },
  {
    icon: Volume2,
    name: "Volume",
    detail: "Mute with the speaker button, or drag the wide volume slider beside it.",
    keys: ["M"],
  },
  {
    icon: List,
    name: "Source",
    detail: "Switches between the mirrors available for the current channel.",
    keys: [],
  },
  {
    icon: Shield,
    name: "Proxy Auto / On / Off",
    detail: "Cycles how the stream is fetched. Auto tries direct first, then the relay.",
    keys: [],
  },
  {
    icon: Settings2,
    name: "Quality",
    detail: "Appears when a stream offers several resolutions. Auto adapts to your connection.",
    keys: [],
  },
  {
    icon: RectangleHorizontal,
    name: "Theater mode",
    detail: "Gives the player a taller frame without leaving the page.",
    keys: ["T"],
  },
  {
    icon: Maximize,
    name: "Fullscreen",
    detail: "Fills the screen with the stream. Press the same button or Esc to leave.",
    keys: ["F"],
  },
  {
    icon: PictureInPicture2,
    name: "Picture in Picture",
    detail: "Pops the stream into a floating window while you browse other tabs.",
    keys: [],
  },
  {
    icon: Copy,
    name: "Copy M3U8",
    detail: "Copies the active stream link so you can open it in another player.",
    keys: [],
  },
];

const shortcuts = [
  { keys: ["Space", "K"], label: "Play or pause" },
  { keys: ["M"], label: "Mute or unmute" },
  { keys: ["F"], label: "Fullscreen" },
  { keys: ["T"], label: "Theater mode" },
];

export default function HelpPage() {
  return (
    <div className={styles.page}>
      <Header />

      <main id="main" className={`app-container ${styles.main}`}>
        <section className={styles.hero} aria-labelledby="help-heading">
          <span className={styles.eyebrow}>
            <BookOpen size={14} aria-hidden="true" />
            Help Center
          </span>
          <h1 id="help-heading" className={styles.heroTitle}>
            Run the player like a pro
          </h1>
          <p className={styles.heroLead}>
            Everything you need to watch, reorder, and rescue a live stream — from the first tap to
            the last troubleshooting step.
          </p>

          <div className={styles.heroChips}>
            <span className={styles.chip}>
              <CheckCircle2 size={13} aria-hidden="true" />
              No account needed
            </span>
            <span className={styles.chip}>
              <RefreshCw size={13} aria-hidden="true" />
              Automatic failover
            </span>
            <span className={styles.chip}>
              <Keyboard size={13} aria-hidden="true" />
              Keyboard ready
            </span>
          </div>

          <div className={styles.heroActions}>
            <Link href="/" className={styles.primaryBtn}>
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back to Live TV</span>
            </Link>
            <a href="#quick-start" className={styles.ghostBtn}>
              <span>Start with the basics</span>
              <ArrowRight size={15} aria-hidden="true" />
            </a>
          </div>
        </section>

        <div className={styles.layout}>
          <aside className={styles.toc} aria-label="On this page">
            <p className={styles.tocLabel}>On this page</p>
            <nav className={styles.tocNav}>
              {contents.map((item) => (
                <a key={item.id} href={`#${item.id}`} className={styles.tocLink}>
                  {item.label}
                </a>
              ))}
            </nav>
          </aside>

          <div className={styles.content}>
            <section
              id="quick-start"
              className={styles.section}
              aria-labelledby="quick-start-title"
            >
              <header className={styles.sectionHead}>
                <span className={styles.sectionIndex} aria-hidden="true">
                  01
                </span>
                <div>
                  <h2 id="quick-start-title">Start watching in three steps</h2>
                  <p>The whole flow stays on one page, so nothing interrupts the stream.</p>
                </div>
              </header>

              <ol className={styles.steps}>
                <li className={styles.step}>
                  <span className={styles.stepNum} aria-hidden="true">
                    1
                  </span>
                  <div>
                    <h3>Choose a channel</h3>
                    <p>
                      Scroll to <strong>All Channels</strong> and tap any tile. The player at the
                      top switches instantly and keeps the page where you are.
                    </p>
                  </div>
                </li>
                <li className={styles.step}>
                  <span className={styles.stepNum} aria-hidden="true">
                    2
                  </span>
                  <div>
                    <h3>Press play if your browser asks</h3>
                    <p>
                      Browsers sometimes block sound until you interact. Press the play button in
                      the control bar, or press <kbd>Space</kbd>.
                    </p>
                  </div>
                </li>
                <li className={styles.step}>
                  <span className={styles.stepNum} aria-hidden="true">
                    3
                  </span>
                  <div>
                    <h3>Let the player recover for you</h3>
                    <p>
                      If a mirror stalls, the player retries through the relay, then moves to the
                      next mirror, and finally offers the next channel. You can also pick a source
                      yourself.
                    </p>
                  </div>
                </li>
              </ol>
            </section>

            <section
              id="player-controls"
              className={styles.section}
              aria-labelledby="player-controls-title"
            >
              <header className={styles.sectionHead}>
                <span className={styles.sectionIndex} aria-hidden="true">
                  02
                </span>
                <div>
                  <h2 id="player-controls-title">Player controls</h2>
                  <p>
                    Controls fade away after five seconds of playback. Move the pointer or tap the
                    video once to bring them back.
                  </p>
                </div>
              </header>

              <dl className={styles.controlList}>
                {controls.map((control) => {
                  const Icon = control.icon;
                  return (
                    <div key={control.name} className={styles.controlRow}>
                      <dt className={styles.controlName}>
                        <span className={styles.controlIcon} aria-hidden="true">
                          <Icon size={15} />
                        </span>
                        {control.name}
                      </dt>
                      <dd className={styles.controlDetail}>{control.detail}</dd>
                      <dd className={styles.controlKeys}>
                        {control.keys.length > 0 ? (
                          control.keys.map((key) => <kbd key={key}>{key}</kbd>)
                        ) : (
                          <span className={styles.controlKeysEmpty} aria-label="No shortcut">
                            —
                          </span>
                        )}
                      </dd>
                    </div>
                  );
                })}
              </dl>

              <p className={styles.note}>
                <Pause size={15} aria-hidden="true" />
                <span>
                  Pausing stops the picture but the stream keeps running live, so play resumes at
                  the current moment rather than where you paused.
                </span>
              </p>
            </section>

            <section id="shortcuts" className={styles.section} aria-labelledby="shortcuts-title">
              <header className={styles.sectionHead}>
                <span className={styles.sectionIndex} aria-hidden="true">
                  03
                </span>
                <div>
                  <h2 id="shortcuts-title">Keyboard shortcuts</h2>
                  <p>Shortcuts work anywhere on the page except inside a text input.</p>
                </div>
              </header>

              <div className={styles.shortcutGrid}>
                {shortcuts.map((shortcut) => (
                  <div key={shortcut.label} className={styles.shortcutCard}>
                    <span className={styles.shortcutKeys}>
                      {shortcut.keys.map((key) => (
                        <kbd key={key}>{key}</kbd>
                      ))}
                    </span>
                    <span className={styles.shortcutLabel}>{shortcut.label}</span>
                  </div>
                ))}
              </div>
            </section>

            <section id="sources" className={styles.section} aria-labelledby="sources-title">
              <header className={styles.sectionHead}>
                <span className={styles.sectionIndex} aria-hidden="true">
                  04
                </span>
                <div>
                  <h2 id="sources-title">Sources, relay, and failover</h2>
                  <p>Every channel ships with one or more mirrors. Here is how the player picks.</p>
                </div>
              </header>

              <div className={styles.twoCol}>
                <div className={styles.infoCard}>
                  <h3>
                    <List size={15} aria-hidden="true" />
                    Source menu
                  </h3>
                  <p>
                    The <strong>Source</strong> button lists every mirror for the current channel. A
                    mirror marked <em>failed</em> stopped responding on this network.
                  </p>
                </div>

                <div className={styles.infoCard}>
                  <h3>
                    <Shield size={15} aria-hidden="true" />
                    KiraProxy relay
                  </h3>
                  <p>
                    Some links are plain HTTP or block direct playback. The relay fetches the
                    playlist for you. <strong>Auto</strong> tries direct first, <strong>On</strong>{" "}
                    always relays, and <strong>Off</strong> stays direct.
                  </p>
                </div>
              </div>

              <h3 className={styles.subHeading}>What happens when a stream fails</h3>
              <ol className={styles.flowList}>
                <li>
                  <span className={styles.flowBadge} aria-hidden="true">
                    1
                  </span>
                  <div>
                    <strong>Direct playback</strong>
                    <p>The player connects to the mirror as-is.</p>
                  </div>
                </li>
                <li>
                  <span className={styles.flowBadge} aria-hidden="true">
                    2
                  </span>
                  <div>
                    <strong>Relay retry</strong>
                    <p>The same mirror is retried through KiraProxy when Auto or On is active.</p>
                  </div>
                </li>
                <li>
                  <span className={styles.flowBadge} aria-hidden="true">
                    3
                  </span>
                  <div>
                    <strong>Next mirror</strong>
                    <p>The player moves to the next working source automatically.</p>
                  </div>
                </li>
                <li>
                  <span className={styles.flowBadge} aria-hidden="true">
                    4
                  </span>
                  <div>
                    <strong>Next channel</strong>
                    <p>
                      When every mirror fails, a five-second countdown moves to the next channel.
                    </p>
                  </div>
                </li>
              </ol>
            </section>

            <section
              id="find-channels"
              className={styles.section}
              aria-labelledby="find-channels-title"
            >
              <header className={styles.sectionHead}>
                <span className={styles.sectionIndex} aria-hidden="true">
                  05
                </span>
                <div>
                  <h2 id="find-channels-title">Find and reorder channels</h2>
                  <p>The directory is yours: arrange it the way you watch.</p>
                </div>
              </header>

              <div className={styles.tipList}>
                <div className={styles.tip}>
                  <span className={styles.tipIcon} aria-hidden="true">
                    <GripVertical size={15} />
                  </span>
                  <div>
                    <h3>Drag to reorder</h3>
                    <p>
                      On a computer, drag any tile onto another to move it. On touch screens, press
                      and hold a tile for a moment, then drag. The order is saved in this browser.
                    </p>
                  </div>
                </div>

                <div className={styles.tip}>
                  <span className={styles.tipIcon} aria-hidden="true">
                    <Keyboard size={15} />
                  </span>
                  <div>
                    <h3>Reorder with the keyboard</h3>
                    <p>
                      Focus a channel tile with Tab, then use the arrow keys to move it earlier or
                      later in your order.
                    </p>
                  </div>
                </div>

                <div className={styles.tip}>
                  <span className={styles.tipIcon} aria-hidden="true">
                    <RefreshCw size={15} />
                  </span>
                  <div>
                    <h3>Reset order</h3>
                    <p>
                      A <strong>Reset order</strong> button appears beside the heading once you have
                      a custom order. It restores the default list after a confirmation.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            <section id="verify" className={styles.section} aria-labelledby="verify-title">
              <header className={styles.sectionHead}>
                <span className={styles.sectionIndex} aria-hidden="true">
                  06
                </span>
                <div>
                  <h2 id="verify-title">Check stream health</h2>
                  <p>The Verify button in the footer probes every channel at once.</p>
                </div>
              </header>

              <div className={styles.verifyGrid}>
                <div className={styles.verifyCard}>
                  <ShieldCheck size={16} aria-hidden="true" />
                  <strong>Live</strong>
                  <p>The manifest and first segment answered directly.</p>
                </div>
                <div className={styles.verifyCard}>
                  <Shield size={16} aria-hidden="true" />
                  <strong>Proxy</strong>
                  <p>The stream works, but needs the relay on this network.</p>
                </div>
                <div className={styles.verifyCard}>
                  <WifiOff size={16} aria-hidden="true" />
                  <strong>Offline</strong>
                  <p>No mirror answered in time.</p>
                </div>
              </div>

              <p className={styles.paragraph}>
                Open the results to filter by status and jump straight to a working channel with the{" "}
                <strong>Watch</strong> or <strong>Proxy</strong> button. Checks run in parallel, so
                a full pass takes seconds rather than minutes.
              </p>
            </section>

            <section
              id="troubleshooting"
              className={styles.section}
              aria-labelledby="troubleshooting-title"
            >
              <header className={styles.sectionHead}>
                <span className={styles.sectionIndex} aria-hidden="true">
                  07
                </span>
                <div>
                  <h2 id="troubleshooting-title">Troubleshooting</h2>
                  <p>Most playback problems clear up with one of these steps.</p>
                </div>
              </header>

              <div className={styles.faq}>
                <details>
                  <summary>Nothing plays until I press play</summary>
                  <p>
                    Browsers block sound and autoplay until you interact with the page. Press the
                    play button in the control bar or <kbd>Space</kbd>. If the video still does not
                    start, press the <strong>Source</strong> button and pick another mirror.
                  </p>
                </details>

                <details>
                  <summary>The player stays on “Connecting…”</summary>
                  <p>
                    A mirror that has not answered within a few seconds is skipped automatically. To
                    speed it up, open <strong>Source</strong> and choose a different mirror, or
                    press the <strong>Shield</strong> button to force the relay.
                  </p>
                </details>

                <details>
                  <summary>Why does the player say “Proxy”?</summary>
                  <p>
                    The source is plain HTTP or refuses direct playback. The relay fetches the
                    stream for you, which is normal and needs no account.
                  </p>
                </details>

                <details>
                  <summary>A channel is marked offline</summary>
                  <p>
                    Every mirror for that channel failed on your network. Run{" "}
                    <strong>Verify</strong> to see what is working right now, or keep browsing — the
                    player moves on to the next channel by itself.
                  </p>
                </details>

                <details>
                  <summary>My custom channel order disappeared</summary>
                  <p>
                    The order lives in this browser&apos;s local storage. Clearing site data, using
                    private browsing, or switching browsers starts from the default list.
                  </p>
                </details>

                <details>
                  <summary>The controls vanished</summary>
                  <p>
                    The control bar hides itself after five seconds of playback. Move the pointer
                    over the video or tap it once to bring the controls back.
                  </p>
                </details>

                <details>
                  <summary>Can I keep KiraIPTV on my home screen?</summary>
                  <p>
                    Yes. Use your browser&apos;s <strong>Add to Home Screen</strong> or{" "}
                    <strong>Install app</strong> option. The site is a progressive web app and
                    remembers the last page for offline viewing of the shell.
                  </p>
                </details>
              </div>
            </section>

            <section id="privacy" className={styles.section} aria-labelledby="privacy-title">
              <header className={styles.sectionHead}>
                <span className={styles.sectionIndex} aria-hidden="true">
                  08
                </span>
                <div>
                  <h2 id="privacy-title">Privacy and accounts</h2>
                  <p>KiraIPTV is built to work without a login.</p>
                </div>
              </header>

              <p className={styles.paragraph}>
                There are no accounts, profiles, or passwords. A random tab identifier is kept in
                session storage only to count active viewers, and your channel order is stored in
                this browser. Nothing personal is sent to the stream sources.
              </p>
              <p className={styles.paragraph}>
                Channels, logos, and stream links belong to their respective public sources. Read
                the <Link href="/about">full disclaimer</Link> for details.
              </p>
            </section>

            <section className={styles.cta} aria-labelledby="help-cta-title">
              <div>
                <h2 id="help-cta-title">Ready when you are</h2>
                <p>Pick a channel and the player handles the rest.</p>
              </div>
              <Link href="/" className={styles.primaryBtn}>
                <Play size={15} aria-hidden="true" />
                <span>Watch Live TV</span>
              </Link>
            </section>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
