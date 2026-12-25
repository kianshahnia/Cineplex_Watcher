import Link from "next/link";

import { Footer } from "../components/Footer";
import { TopBar } from "../components/TopBar";
import styles from "./Privacy.module.css";

export const metadata = {
  title: "Privacy Policy — Cinewatch",
  description:
    "What Cinewatch collects, why, who it is shared with, and how to have it deleted.",
};

/** Shown in the masthead and in section 12. One constant, so they cannot drift. */
const LAST_UPDATED = "December 24, 2026";

const CONTACT_EMAIL = "contact@cinewatch.ca";

/**
 * The bolded-italic "In Short" line that opens most sections of the source
 * document. Rendered as a mono tag plus plain text rather than italics — the
 * 2026-06-05 cleanup removed every visible italic from this app on purpose.
 */
function InShort({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <p className={styles.inShort}>
      <span className={styles.inShortTag}>In short</span>
      <span>{children}</span>
    </p>
  );
}

function Mail(): JSX.Element {
  return (
    <a className={styles.link} href={`mailto:${CONTACT_EMAIL}`}>
      {CONTACT_EMAIL}
    </a>
  );
}

function ContactLink({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Link className={styles.link} href="/contact">
      {children}
    </Link>
  );
}

interface Section {
  /** Anchor target. Kept identical to the source document's ids. */
  id: string;
  title: string;
  body: JSX.Element;
}

/*
 * One array drives both the table of contents and the document body, so a
 * section can never be added, renamed or reordered in one place and not the
 * other — the failure this feature is most likely to produce over time is a
 * contents entry pointing at an anchor that no longer exists.
 */
const SECTIONS: Section[] = [
  {
    id: "infocollect",
    title: "What information do we collect?",
    body: (
      <>
        <h3 className={styles.subhead}>Personal information you disclose to us</h3>
        <InShort>We collect personal information that you provide to us.</InShort>
        <p>
          We collect personal information that you voluntarily provide to us when
          you register on the Services, when you participate in activities on the
          Services, or otherwise when you contact us.
        </p>
        <p>
          <strong>Personal Information Provided by You.</strong> The personal
          information we collect may include the following:
        </p>
        <ul className={styles.list}>
          <li>Email addresses</li>
          <li>Movie, theatre, showtime and seat selections</li>
          <li>Watch names or labels you choose</li>
          <li>Messages you send through our contact form</li>
        </ul>
        <p>
          <strong>Sensitive Information.</strong> We do not process sensitive
          information.
        </p>
        <p>
          All personal information that you provide to us must be true, complete,
          and accurate, and you must notify us of any changes to such personal
          information.
        </p>

        <h3 className={styles.subhead}>Information automatically collected</h3>
        <InShort>
          We automatically collect a limited amount of technical information.
        </InShort>
        <p>
          We temporarily record your IP address to enforce rate limits that
          protect the Services from abuse. These records expire automatically; we
          do not store IP addresses in our database and we do not resolve them to
          a location.
        </p>
        <p>
          When you submit our contact form, we record your browser’s user-agent
          string to help diagnose reported issues.
        </p>
        <p>
          Our servers keep operational logs of request paths, response codes, and
          timing. These do not include IP addresses or information identifying
          you.
        </p>
        <p>
          We do not use analytics services, and we do not collect referring URLs,
          device identifiers, device names, language preferences, or location
          data.
        </p>
      </>
    ),
  },
  {
    id: "infouse",
    title: "How do we process your information?",
    body: (
      <>
        <InShort>
          We process your information to provide, improve, and administer our
          Services, to communicate with you, for security purposes, and to comply
          with law.
        </InShort>
        <p>
          We process your personal information for a variety of reasons, depending
          on how you interact with our Services, including:
        </p>
        <ul className={styles.list}>
          <li>
            <strong>
              To facilitate account creation and authentication and otherwise
              manage user accounts.
            </strong>{" "}
            We may process your information so you can create and log in to your
            account, as well as keep your account in working order.
          </li>
          <li>
            <strong>
              To deliver and facilitate delivery of services to the user.
            </strong>{" "}
            We may process your information to provide you with the requested
            service.
          </li>
          <li>
            <strong>To monitor seat availability.</strong> We periodically check
            the showtimes you select and notify you when the specific seats you
            are watching become available.
          </li>
          <li>
            <strong>To respond to user inquiries and offer support.</strong> We
            may process your information to respond to your inquiries and resolve
            any issues you might have with the requested service.
          </li>
          <li>
            <strong>To send administrative information to you.</strong> We may
            process your information to send you details about the Services,
            changes to our terms and policies, and other similar information.
          </li>
          <li>
            <strong>To protect our Services.</strong> We may process your
            information as part of our efforts to keep our Services safe and
            secure, including abuse monitoring and prevention.
          </li>
          <li>
            <strong>
              To evaluate and improve our Services and your experience.
            </strong>{" "}
            We may process your information when we believe it is necessary to
            evaluate and improve our Services and your experience.
          </li>
          <li>
            <strong>To identify usage trends.</strong> We may process information
            about how the Services are used so we can better understand and
            improve them.
          </li>
          <li>
            <strong>To comply with our legal obligations.</strong> We may process
            your information to comply with our legal obligations, respond to
            legal requests, and exercise, establish, or defend our legal rights.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "legalbases",
    title:
      "What legal bases do we rely on to process your personal information?",
    body: (
      <>
        <InShort>
          We only process your personal information when we believe it is
          necessary and we have a valid legal reason to do so under applicable
          law.
        </InShort>
        <p>
          We may process your information if you have given us specific permission
          (i.e., express consent) to use your personal information for a specific
          purpose, or in situations where your permission can be inferred (i.e.,
          implied consent). You can{" "}
          <a className={styles.link} href="#privacyrights">
            withdraw your consent
          </a>{" "}
          at any time.
        </p>
        <p>
          In some exceptional cases, we may be legally permitted under applicable
          law to process your information without your consent, including, for
          example:
        </p>
        <ul className={styles.list}>
          <li>
            If collection is clearly in the interests of an individual and consent
            cannot be obtained in a timely way
          </li>
          <li>For investigations and fraud detection and prevention</li>
          <li>
            For business transactions provided certain conditions are met
          </li>
          <li>
            If it is contained in a witness statement and the collection is
            necessary to assess, process, or settle an insurance claim
          </li>
          <li>
            For identifying injured, ill, or deceased persons and communicating
            with next of kin
          </li>
          <li>
            If we have reasonable grounds to believe an individual has been, is,
            or may be a victim of financial abuse
          </li>
          <li>
            If it is reasonable to expect that collection and use with consent
            would compromise the availability or accuracy of the information, and
            the collection is reasonable for purposes related to investigating a
            breach of an agreement or a contravention of the laws of Canada or a
            province
          </li>
          <li>
            If disclosure is required to comply with a subpoena, warrant, court
            order, or rules of the court relating to the production of records
          </li>
          <li>
            If it was produced by an individual in the course of their employment,
            business, or profession and the collection is consistent with the
            purposes for which the information was produced
          </li>
          <li>
            If the collection is solely for journalistic, artistic, or literary
            purposes
          </li>
          <li>
            If the information is publicly available and is specified by the
            regulations
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "whoshare",
    title: "When and with whom do we share your personal information?",
    body: (
      <>
        <InShort>
          We may share information in specific situations described in this
          section and with the third parties listed below.
        </InShort>
        <p>
          <strong>
            Vendors, Consultants, and Other Third-Party Service Providers.
          </strong>{" "}
          We may share your data with third-party vendors, service providers, or
          contractors (“third parties”) who perform services for us or on our
          behalf and require access to such information to do that work.
        </p>
        <p>
          The third parties we may share personal information with are as follows:
        </p>
        <ul className={styles.list}>
          <li>
            <strong>Cloud Computing Services</strong> — OVHcloud
          </li>
          <li>
            <strong>Communicate and Chat with Users</strong> — Resend
          </li>
          <li>
            <strong>Content Optimization</strong> — Google Fonts and The Movie
            Database (TMDB)
          </li>
        </ul>
        <p>
          <strong>Transfers outside Quebec and Canada.</strong> Our servers are
          located in Quebec, Canada. Resend, Google Fonts, and The Movie Database
          are located in the United States, so information shared with them is
          processed outside Quebec and outside Canada, and may be subject to the
          laws of that country.
        </p>
        <p>
          We also may need to share your personal information in the following
          situations:
        </p>
        <ul className={styles.list}>
          <li>
            <strong>Business Transfers.</strong> We may share or transfer your
            information in connection with, or during negotiations of, any merger,
            sale of company assets, financing, or acquisition of all or a portion
            of our business to another company.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "cookies",
    title: "Do we use cookies and other tracking technologies?",
    body: (
      <>
        <InShort>
          We use one strictly necessary cookie and no tracking technologies.
        </InShort>
        <p>
          We use a single cookie, <code className={styles.code}>session_token</code>,
          which keeps you signed in after you click a magic link. It is httpOnly
          (not readable by scripts running on the page), restricted to our own
          site, sent only over HTTPS, and expires after 7 days. Signing out
          deletes it.
        </p>
        <p>
          We also store three items in your browser’s local storage: seat selections
          you have made but not yet saved, your watchlist display preferences, and
          which service notices you have read. All three stay on your device and are
          never transmitted to us.
        </p>
        <p>
          <strong>
            We do not use analytics, advertising, retargeting, web beacons, or
            tracking pixels, and we do not permit third parties to place tracking
            technologies on our Services.
          </strong>
        </p>
        <p>
          Most web browsers accept cookies by default. You can usually set your
          browser to remove or reject cookies, but doing so will prevent you from
          staying signed in.
        </p>
      </>
    ),
  },
  {
    id: "inforetain",
    title: "How long do we keep your information?",
    body: (
      <>
        <InShort>
          We keep your information for as long as necessary to fulfill the
          purposes outlined in this Privacy Notice unless otherwise required by
          law.
        </InShort>
        <p>
          We will only keep your personal information for as long as it is
          necessary for the purposes set out in this Privacy Notice, unless a
          longer retention period is required or permitted by law. In general, we
          keep your account information for as long as you have an account with
          us.
        </p>
        <p>
          <strong>When you delete your account,</strong> your watches and
          seat-tracking history are deleted with it. We retain a limited
          operational record — a log of alert messages we sent you and any support
          correspondence — together with login records kept for security purposes.
          These contain your email address.
        </p>
        <p>
          When we have no ongoing legitimate business need to process your
          personal information, we will either delete or anonymize it, or, if this
          is not possible (for example, because it has been stored in backup
          archives), we will securely store it and isolate it from any further
          processing until deletion is possible.
        </p>
      </>
    ),
  },
  {
    id: "infosafe",
    title: "How do we keep your information safe?",
    body: (
      <>
        <InShort>
          We aim to protect your personal information through a system of
          organizational and technical security measures.
        </InShort>
        <p>
          We have implemented appropriate and reasonable technical and
          organizational security measures designed to protect the security of any
          personal information we process. These include passwordless
          authentication (we never store passwords), session tokens held in
          httpOnly cookies that page scripts cannot read, encrypted connections
          (HTTPS) across our Services, rate limiting to prevent abuse, and
          restricting database access to our own servers.
        </p>
        <p>
          However, despite our safeguards and efforts to secure your information,
          no electronic transmission over the internet or information storage
          technology can be guaranteed to be 100% secure, so we cannot promise or
          guarantee that hackers, cybercriminals, or other unauthorized third
          parties will not be able to defeat our security and improperly collect,
          access, steal, or modify your information. Although we will do our best
          to protect your personal information, transmission of personal
          information to and from our Services is at your own risk. You should
          only access the Services within a secure environment.
        </p>
      </>
    ),
  },
  {
    id: "infominors",
    title: "Do we collect information from minors?",
    body: (
      <>
        <InShort>
          We do not knowingly collect data from or market to children under 18
          years of age or the equivalent age as specified by law in your
          jurisdiction.
        </InShort>
        <p>
          We do not knowingly collect, solicit data from, or market to children
          under 18 years of age or the equivalent age as specified by law in your
          jurisdiction, nor do we knowingly sell such personal information. By
          using the Services, you represent that you are at least 18 or the
          equivalent age as specified by law in your jurisdiction, or that you are
          the parent or guardian of such a minor and consent to that minor’s use
          of the Services. If we learn that personal information from users less
          than 18 years of age has been collected, we will deactivate the account
          and take reasonable measures to promptly delete such data from our
          records. If you become aware of any data we may have collected from
          children under age 18, please contact us at <Mail />.
        </p>
      </>
    ),
  },
  {
    id: "privacyrights",
    title: "What are your privacy rights?",
    body: (
      <>
        <InShort>
          In some regions, such as Canada, you have rights that allow you greater
          access to and control over your personal information.
        </InShort>
        <p>
          In some regions (like Canada), you have certain rights under applicable
          data protection laws. These may include the right (i) to request access
          and obtain a copy of your personal information, (ii) to request
          rectification or erasure, (iii) to restrict the processing of your
          personal information, (iv) if applicable, to data portability, and (v)
          not to be subject to automated decision-making. If a decision that
          produces legal or similarly significant effects is made solely by
          automated means, we will inform you, explain the main factors, and offer
          a simple way to request human review. In certain circumstances, you may
          also have the right to object to the processing of your personal
          information. You can make such a request by contacting us using the
          details in the{" "}
          <a className={styles.link} href="#contact">
            How can you contact us about this notice?
          </a>{" "}
          section below.
        </p>
        <p>
          We will consider and act upon any request in accordance with applicable
          data protection laws.
        </p>
        <p>
          <strong>Withdrawing your consent:</strong> If we are relying on your
          consent to process your personal information, which may be express
          and/or implied consent depending on the applicable law, you have the
          right to withdraw your consent at any time by contacting us using the
          details in the{" "}
          <a className={styles.link} href="#contact">
            How can you contact us about this notice?
          </a>{" "}
          section below.
        </p>
        <p>
          However, please note that this will not affect the lawfulness of the
          processing before its withdrawal, nor, when applicable law allows, will
          it affect the processing of your personal information conducted in
          reliance on lawful processing grounds other than consent.
        </p>
        <p>
          <strong>Account Information.</strong> You can delete individual watches
          at any time from your dashboard. To review or change other information
          in your account, or to close your account entirely, contact us using the
          contact information provided.
        </p>
        <p>
          Upon your request to close your account, we will delete your account and
          information from our active databases, subject to the limited
          operational records described in{" "}
          <a className={styles.link} href="#inforetain">
            How long do we keep your information?
          </a>{" "}
          above.
        </p>
        <p>
          If you have questions or comments about your privacy rights, you may
          email us at <Mail />.
        </p>
      </>
    ),
  },
  {
    id: "dnt",
    title: "Controls for do-not-track features",
    body: (
      <>
        <p>
          Most web browsers and some mobile operating systems and mobile
          applications include a Do-Not-Track (“DNT”) feature or setting you can
          activate to signal your privacy preference not to have data about your
          online browsing activities monitored and collected. At this stage, no
          uniform technology standard for recognizing and implementing DNT signals
          has been finalized. As such, we do not currently respond to DNT browser
          signals or any other mechanism that automatically communicates your
          choice not to be tracked online. If a standard for online tracking is
          adopted that we must follow in the future, we will inform you about that
          practice in a revised version of this Privacy Notice.
        </p>
        <p>
          We note that we do not track our users across websites or over time, and
          we do not permit third parties to do so on our Services.
        </p>
      </>
    ),
  },
  {
    id: "watchdata",
    title: "Your watch data",
    body: (
      <>
        <p>
          When you track a showtime, we store which film, theatre and date you
          selected, the specific seats you are watching, any name you give the
          watch, and a record of when those seats changed availability. Together
          this can reveal what you plan to see and when.
        </p>
        <p>
          We use it for one purpose: checking those seats and alerting you when
          they open. We do not build profiles, infer your preferences, analyse
          your viewing habits, or use this information to make automated decisions
          about you. We do not share it with Cineplex, with advertisers, or with
          anyone else.
        </p>
        <p>
          Your watches are visible only to you. They are deleted when you delete
          the watch, and when you request to delete your account.
        </p>
      </>
    ),
  },
  {
    id: "policyupdates",
    title: "Do we make updates to this notice?",
    body: (
      <>
        <InShort>
          Yes, we will update this notice as necessary to stay compliant with
          relevant laws.
        </InShort>
        <p>
          We may update this Privacy Notice from time to time. The updated version
          will be indicated by an updated “Last updated” date at the top of this
          Privacy Notice. If we make material changes to this Privacy Notice, we
          may notify you either by prominently posting a notice of such changes or
          by directly sending you a notification. We encourage you to review this
          Privacy Notice frequently to be informed of how we are protecting your
          information.
        </p>
      </>
    ),
  },
  {
    id: "contact",
    title: "How can you contact us about this notice?",
    body: (
      <>
        <p>
          If you have questions or comments about this notice, you may email us at{" "}
          <Mail />, or reach us through the{" "}
          <ContactLink>contact form</ContactLink>.
        </p>
        <p>
          The person responsible for privacy matters is Kian Shahnia, operating as
          Cinewatch, in Canada.
        </p>
      </>
    ),
  },
  {
    id: "request",
    title: "How can you review, update, or delete the data we collect from you?",
    body: (
      <>
        <p>
          Based on the applicable laws of your country, you may have the right to
          request access to the personal information we collect from you, details
          about how we have processed it, correct inaccuracies, or delete your
          personal information. You may also have the right to withdraw your
          consent to our processing of your personal information. These rights may
          be limited in some circumstances by applicable law.
        </p>
        <p>
          To request to review, update, or delete your personal information, please
          use our <ContactLink>contact form</ContactLink>.
        </p>
      </>
    ),
  },
];

/** The lead-in bullets above the contents. `href` targets a section id. */
const SUMMARY: { href: string; question: string; answer: React.ReactNode }[] = [
  {
    href: "#infocollect",
    question: "What personal information do we process?",
    answer:
      "When you visit, use, or navigate our Services, we may process personal information depending on how you interact with us and the Services, the choices you make, and the features you use.",
  },
  {
    href: "#infocollect",
    question: "Do we process any sensitive personal information?",
    answer: (
      <>
        Some information may be considered “special” or “sensitive” in certain
        jurisdictions, for example racial or ethnic origins, sexual orientation,
        and religious beliefs. <strong>We do not process sensitive personal
        information.</strong>
      </>
    ),
  },
  {
    href: "#infocollect",
    question: "Do we collect any information from third parties?",
    answer: "We do not collect any information from third parties.",
  },
  {
    href: "#infouse",
    question: "How do we process your information?",
    answer:
      "We process your information to provide, improve, and administer our Services, to communicate with you, for security purposes, and to comply with law. We process your information only when we have a valid legal reason to do so.",
  },
  {
    href: "#whoshare",
    question:
      "In what situations and with which parties do we share personal information?",
    answer:
      "We may share information in specific situations and with specific third parties.",
  },
  {
    href: "#cookies",
    question: "Do we use cookies or tracking technologies?",
    answer: (
      <>
        We use a single strictly necessary cookie to keep you signed in.{" "}
        <strong>
          We do not use analytics, advertising, or any third-party tracking.
        </strong>
      </>
    ),
  },
  {
    href: "#infosafe",
    question: "How do we keep your information safe?",
    answer:
      "We have organizational and technical processes and procedures in place to protect your personal information. However, no electronic transmission over the internet or information storage technology can be guaranteed to be 100% secure.",
  },
  {
    href: "#privacyrights",
    question: "What are your rights?",
    answer:
      "Depending on where you are located, applicable privacy law may give you certain rights regarding your personal information.",
  },
];

export default function PrivacyPage(): JSX.Element {
  return (
    <>
      <TopBar />
      <main className={`${styles.main} container`}>
        <header className={styles.head}>
          <span className={styles.kicker}>Legal</span>
          <h1 className={styles.title}>Privacy Policy</h1>
          <p className={styles.updated}>Last updated {LAST_UPDATED}</p>
        </header>

        <div className={styles.lede}>
          <p>
            This Privacy Notice for Kian Shahnia (doing business as Cinewatch)
            (“we,” “us,” or “our”) describes how and why we might access, collect,
            store, use, and/or share (“process”) your personal information when
            you use our services (“Services”), including when you:
          </p>
          <ul className={styles.list}>
            <li>
              Visit our website at{" "}
              <Link className={styles.link} href="/">
                cinewatch.ca
              </Link>{" "}
              or any website of ours that links to this Privacy Notice
            </li>
            <li>Contact us with questions, feedback, or support requests</li>
          </ul>
          <p>
            <strong>Questions or concerns?</strong> Reading this Privacy Notice
            will help you understand your privacy rights and choices. We are
            responsible for making decisions about how your personal information
            is processed. If you do not agree with our policies and practices,
            please do not use our Services. If you still have any questions or
            concerns, please contact us at <Mail />.
          </p>
        </div>

        {/* --- summary of key points --- */}
        <section className={styles.summary} aria-labelledby="summary-heading">
          <h2 className={styles.blockHead} id="summary-heading">
            Summary of key points
          </h2>
          <p className={styles.blockNote}>
            This summary provides key points from our Privacy Notice. You can find
            more detail on any topic by following the link after each point, or by
            using the table of contents below.
          </p>
          <dl className={styles.summaryList}>
            {SUMMARY.map((item) => (
              <div className={styles.summaryItem} key={item.question}>
                <dt className={styles.summaryQ}>
                  <a className={styles.link} href={item.href}>
                    {item.question}
                  </a>
                </dt>
                <dd className={styles.summaryA}>{item.answer}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* --- contents --- */}
        <nav className={styles.toc} aria-labelledby="toc-heading">
          <h2 className={styles.blockHead} id="toc-heading">
            Table of contents
          </h2>
          <ol className={styles.tocList}>
            {SECTIONS.map((section, i) => (
              <li className={styles.tocItem} key={section.id}>
                <a className={styles.tocLink} href={`#${section.id}`}>
                  <span className={styles.tocNum}>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className={styles.tocText}>{section.title}</span>
                </a>
              </li>
            ))}
          </ol>
        </nav>

        {/* --- the document --- */}
        <div className={styles.doc}>
          {SECTIONS.map((section, i) => (
            /* `scroll-margin-top` on `.section` is what keeps the sticky TopBar
               from covering a heading you just jumped to. */
            <section className={styles.section} id={section.id} key={section.id}>
              <h2 className={styles.sectionHead}>
                <span className={styles.sectionNum}>
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span>{section.title}</span>
              </h2>
              <div className={styles.prose}>{section.body}</div>
            </section>
          ))}
        </div>

        <p className={styles.fineprint}>
          This Privacy Policy was created using Termly’s{" "}
          <a
            className={styles.link}
            href="https://termly.io/products/privacy-policy-generator/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Privacy Policy Generator
          </a>
          .
        </p>
      </main>
      <Footer />
    </>
  );
}
