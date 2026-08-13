import { AuditoriumColumn } from "../components/AuditoriumColumn";
import { Footer } from "../components/Footer";
import { TopBar } from "../components/TopBar";
import { ContactForm } from "./ContactForm";
import styles from "./ContactForm.module.css";

export const metadata = {
  title: "Contact — Cinewatch",
  description:
    "Questions, bugs, feature requests — reach the person who built Cinewatch.",
};

export default function ContactPage(): JSX.Element {
  return (
    <>
      <TopBar />
      <main className={`${styles.main} container`}>
        {/* Kicker + title, then one full-width rule. That rule is the page's
            only structural line now that there is no card around the form. */}
        <header className={styles.head}>
          <span className={styles.kicker}>Contact</span>
          <h1 className={styles.title}>Get in touch.</h1>
        </header>

        {/*
          `AuditoriumColumn` is handed down as a prop instead of being imported
          inside `ContactForm`. It is a server component with zero client JS, and
          importing it into a `"use client"` module would drag it into the client
          bundle for no reason.
        */}
        <ContactForm aside={<AuditoriumColumn />} />
      </main>
      <Footer />
    </>
  );
}
