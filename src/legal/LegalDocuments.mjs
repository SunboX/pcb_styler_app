// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Authored disclosures for the free, browser-based PCB Styler. */
export class LegalDocuments {
    /** Each document has two complete translations and a single permanent route. */
    static all() {
        return [
            {
                slug: 'impressum',
                title: { de: 'Impressum', en: 'Legal notice' },
                de: `<h2>Anbieter und Kontakt</h2>
<p>André Fiedler betreibt PCB Styler unter dem Namen Andrés Werkstatt. Die folgenden Angaben gelten für pcb-styler.app gemäß <a href="https://www.gesetze-im-internet.de/ddg/__5.html">§ 5 DDG</a>.</p>
{{provider}}
<h2>Software und Lizenzen</h2>
<p>PCB Styler ist ein Projekt von André Fiedler (SunboX). Sie finden den <a href="https://github.com/SunboX/pcb_styler_app">Quellcode mit Lizenzhinweisen</a> auf GitHub. Der offene Programmcode steht unter der AGPL-3.0-or-later, die Dokumentation unter CC BY-SA 4.0. Für eingebundene Bibliotheken und andere Bestandteile gelten die jeweiligen <a href="/licenses.txt" target="_blank" rel="noopener noreferrer">Lizenztexte</a>.</p>`,
                en: `<h2>Provider and contact</h2>
<p>André Fiedler operates PCB Styler under the name Andrés Werkstatt. These details apply to pcb-styler.app under <a href="https://www.gesetze-im-internet.de/ddg/__5.html">section 5 of the German Digital Services Act (DDG)</a>.</p>
{{provider}}
<h2>Software and licences</h2>
<p>PCB Styler is a project by André Fiedler (SunboX). The <a href="https://github.com/SunboX/pcb_styler_app">source code and licence notices</a> are available on GitHub. The open-source code is licensed under AGPL-3.0-or-later and the documentation under CC BY-SA 4.0. Bundled libraries and other components retain their <a href="/licenses.txt" target="_blank" rel="noopener noreferrer">respective licences</a>.</p>`
            },
            {
                slug: 'terms',
                title: {
                    de: 'Allgemeine Geschäftsbedingungen (AGB)',
                    en: 'Terms and conditions'
                },
                de: `<h2>Geltungsbereich</h2>
<p>Diese Bedingungen beschreiben die Nutzung der Webanwendung PCB Styler auf pcb-styler.app. Anbieter ist André Fiedler, Andrés Werkstatt. Die Kontaktdaten finden Sie im <a href="/impressum.html">Impressum</a>.</p>
<h2>Umfang der Anwendung</h2>
<p>Sie können KiCad- und Altium-Platinen im Browser öffnen, die Darstellung anpassen, Bauteile markieren und Ansichten als SVG oder PNG exportieren. Ein Projektarchiv im ZIP-Format enthält auch die ursprüngliche Platinendatei. Prüfen Sie vor der Weitergabe, welche Daten das Archiv enthält.</p>
<p>Die Anwendung ist kostenlos und erfordert kein Konto. Sie benötigen einen aktuellen Browser. Speichern Sie Ihren Arbeitsstand vor dem Verlassen oder Neuladen der Seite als Projekt auf Ihrem Gerät. Wir speichern keine Sicherungskopie Ihrer Platine.</p>
<h2>Eigene Inhalte und Ergebnisse</h2>
<p>Nutzen Sie nur Dateien, die Sie verarbeiten dürfen. Ihre Rechte und die Rechte Dritter an den Entwürfen bleiben bestehen. Die <a href="/impressum.html">Softwarelizenzen</a> bleiben von diesen Bedingungen unberührt.</p>
<p>Darstellung und Export können von den Quelldaten abweichen. Vergleichen Sie Ergebnisse vor der Fertigung oder Bestückung mit Ihrem Originalentwurf. Die gesetzliche Haftung und zwingende Verbraucherrechte bleiben unberührt.</p>
<h2>Datenschutz und Beendigung</h2>
<p>Einzelheiten finden Sie in der <a href="/privacy.html">Datenschutzerklärung</a> und den <a href="/refunds.html">Hinweisen zu Widerruf, Erstattung und Kündigung</a>.</p>`,
                en: `<h2>Scope</h2>
<p>These terms cover the use of the PCB Styler web app at pcb-styler.app. The provider is André Fiedler, Andrés Werkstatt. See the <a href="/impressum.html">legal notice</a> for contact details.</p>
<h2>Using the app</h2>
<p>You can open KiCad and Altium boards in your browser, customise their appearance, highlight components and export SVG or PNG images. A ZIP project archive also contains the original board file. Check its contents before sharing it.</p>
<p>The app is free to use and requires no account. You need a current browser. Save your work as a project on your device before you leave or reload the page. We do not keep a backup of your board.</p>
<h2>Your files and results</h2>
<p>Use only files you are entitled to process. You and third parties retain your respective rights in the designs. These terms do not limit your rights under the <a href="/impressum.html">software licences</a>.</p>
<p>Previews and exports may differ from the source data. Compare results with your original design before manufacturing or assembly. Statutory liability and mandatory consumer rights remain unaffected.</p>
<h2>Privacy and stopping use</h2>
<p>See the <a href="/privacy.html">privacy policy</a> and the <a href="/refunds.html">information on withdrawal, refunds and cancellation</a>.</p>`
            },
            {
                slug: 'refunds',
                title: {
                    de: 'Widerruf, Erstattung und Kündigung',
                    en: 'Withdrawal, refunds and cancellation'
                },
                de: `<h2>Kostenlose Nutzung beenden</h2>
<p>PCB Styler bietet auf dieser Website keine kostenpflichtige Bestellung und kein Abonnement an. Durch das Öffnen, Bearbeiten oder Exportieren einer Platine entsteht keine Zahlungspflicht. Speichern Sie Ihre Arbeit und schließen Sie den Tab, um die Nutzung zu beenden.</p>
<h2>Zahlungen und Rückfragen</h2>
<p>Für die Nutzung der Webanwendung ziehen wir kein Geld ein. Falls Sie eine Abbuchung mit Bezug zu PCB Styler sehen, wenden Sie sich bitte an den <a href="/impressum.html">Anbieter</a>. Senden Sie keine Karten- oder Zugangsdaten. Gesetzliche Rechte bleiben unberührt.</p>
<h2>Einwilligung widerrufen</h2>
<p>Sie können Ihre Einwilligung in die optionale Nutzungsanalyse jederzeit in den <a href="/?privacy=analytics">Analyse-Einstellungen</a> widerrufen. Weitere Informationen enthält die <a href="/privacy.html">Datenschutzerklärung</a>.</p>`,
                en: `<h2>Stopping use</h2>
<p>PCB Styler offers no paid orders or subscriptions on this website. Opening, styling or exporting a board incurs no charge. To stop using the app, save your work and close the tab.</p>
<h2>Payments and questions</h2>
<p>We collect no payment for using the web app. If you see a charge referring to PCB Styler, please contact the <a href="/impressum.html">provider</a>. Do not send card details or login credentials. Your statutory rights remain unaffected.</p>
<h2>Withdrawing consent</h2>
<p>You can withdraw consent to optional analytics at any time in <a href="/?privacy=analytics">Analytics settings</a>. See the <a href="/privacy.html">privacy policy</a> for details.</p>`
            },
            {
                slug: 'privacy',
                title: { de: 'Datenschutzerklärung', en: 'Privacy policy' },
                de: `<h2>Verantwortlicher</h2>
{{provider}}
<h2>Ihre Platinen und Exporte</h2>
<p>PCB Styler verarbeitet lokal geöffnete Platinen und ZIP-Archive im Browser. Die Anwendung lädt diese Dateien zum Bearbeiten und Exportieren nicht auf den Server hoch. Gespeicherte Projekte enthalten die ursprüngliche Platinendatei und Ihre Einstellungen. Sie entscheiden selbst über das Speichern, Teilen und Löschen.</p>
<p>Die Adresse der Seite beschreibt die geöffnete Ansicht, damit Sie sie als Link speichern oder teilen können. Sie kann den Dateinamen, Bauteilbezeichnungen, Beschriftungen und Farbeinstellungen enthalten, nicht jedoch die Platinendatei. Dateinamen und Beschriftungen stehen hinter dem Zeichen # und werden beim Aufruf nicht an den Webserver übertragen. Führt ein Link zu einer öffentlichen Platine auf GitHub, lädt Ihr Browser die Datei direkt von dort. GitHub erhält dabei Verbindungsdaten wie Ihre IP-Adresse. Rechtsgrundlage ist unser berechtigtes Interesse, die verlinkte Platine anzuzeigen (Art. 6 Abs. 1 Buchst. f DSGVO). Es gilt die <a href="https://docs.github.com/de/site-policy/privacy-policies/github-general-privacy-statement">Datenschutzerklärung von GitHub</a>.</p>
<p>Wenn Sie einem Browserassistenten Zugriff auf die WebMCP-Werkzeuge geben, kann er Informationen zur geöffneten Platine abrufen und Exporte erhalten. Prüfen Sie die Freigaben und Datenschutzangaben des jeweiligen Assistenten, bevor Sie vertrauliche Entwürfe verwenden.</p>
<h2>Website und Kontakt</h2>
<p>Um die Website auszuliefern, Störungen zu beheben und Missbrauch abzuwehren, verarbeiten wir und unser Hosting-Dienstleister Verbindungsdaten wie IP-Adresse, Zeitpunkt, angeforderte Adresse, Statuscode und Browserkennung. Ohne diese Verbindung ist der Abruf der Website nicht möglich. Rechtsgrundlage ist unser berechtigtes Interesse an einem sicheren und zuverlässigen Betrieb (Art. 6 Abs. 1 Buchst. f DSGVO).</p>
<p>Wenn Sie uns kontaktieren, verarbeiten wir Ihre Nachricht und die angegebenen Kontaktdaten zur Beantwortung. Unser E-Mail-Dienstleister verarbeitet dafür die erforderlichen Daten. Grundlage ist unser berechtigtes Interesse an der Bearbeitung Ihrer Anfrage (Art. 6 Abs. 1 Buchst. f DSGVO), bei vertraglichen oder vorvertraglichen Anfragen Art. 6 Abs. 1 Buchst. b DSGVO. Folgen Sie externen Links, erhält die Zielseite Verbindungsdaten und es gelten ihre eigenen Datenschutzhinweise.</p>
<h2>Cookies und Browserspeicher</h2>
<p>Wir verwenden den lokalen Browserspeicher, um Ihre Sprachwahl, das Farbschema und Ihre Entscheidung zur Analyse zu berücksichtigen. Diese Einstellungen bleiben bis zur Änderung oder Löschung der Websitedaten auf Ihrem Gerät. Ist der Speicher gesperrt, gilt die Analyseentscheidung nur für die geöffnete Seite. Grundlage ist unser berechtigtes Interesse an der Umsetzung Ihrer Auswahl (Art. 6 Abs. 1 Buchst. f DSGVO und § 25 Abs. 2 Nr. 2 TDDDG).</p>
<h2>Freiwillige Nutzungsanalyse</h2>
<p><strong>Sie können PCB Styler ohne Analyse verwenden.</strong> Erst mit Ihrer Einwilligung lädt die Anwendung ein Skript von analytics.andrefiedler.de. Wir nutzen diesen Dienst, um die Nutzung zu verstehen und Fehler zu beheben. Das Skript benötigt keine Analyse-Cookies. Es wertet Gerätemerkmale aus, um den Browser pseudonym wiederzuerkennen (Fingerprinting).</p>
<p>Dazu gehören Browser, Betriebssystem, Sprache, Bildschirm, Schriftarten und Signale aus Canvas, WebGL und der Audio-Schnittstelle. Der Analysedienst erhält außerdem Ihre IP-Adresse, Seitenadresse und -titel, Verweisadresse, Nutzungsdauer, die Anzahl von Klicks und Mausbewegungen sowie technische Fehlerberichte. Seiten- und Verweisadresse werden vor der Übermittlung auf Domain und Pfad gekürzt. Angaben zur geöffneten Ansicht wie Dateiname und Beschriftungen gehören nicht dazu. Adressen und Fehlermeldungen können persönliche Angaben enthalten. Pseudonyme Daten sind nicht anonym.</p>
<p>Die Rechtsgrundlagen sind <a href="https://eur-lex.europa.eu/eli/reg/2016/679/oj/deu">Art. 6 Abs. 1 Buchst. a DSGVO</a> und <a href="https://www.gesetze-im-internet.de/ttdsg/__25.html">§ 25 Abs. 1 TDDDG</a>. Sie können Ihre Einwilligung jederzeit in den <a href="/?privacy=analytics">Analyse-Einstellungen</a> widerrufen. Der Widerruf beendet die weitere Übermittlung und lässt die Rechtmäßigkeit der vorherigen Verarbeitung unberührt.</p>
<h2>Speicherdauer</h2>
<p>Verbindungsdaten werden aufbewahrt, solange sie für die Auslieferung, Fehlerklärung und Abwehr von Missbrauch benötigt werden. Für Analysedaten ist die Dauer der jeweiligen Nutzungsauswertung und Fehleranalyse maßgeblich. Anschließend werden personenbezogene Daten gelöscht oder anonymisiert. Nachrichten werden nach Abschluss der Bearbeitung gelöscht, soweit keine gesetzlichen Aufbewahrungspflichten oder konkreten Rechtsansprüche eine längere Aufbewahrung erfordern.</p>
<h2>Ihre Rechte</h2>
<p>Unter den gesetzlichen Voraussetzungen können Sie Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und Datenübertragbarkeit verlangen. Sie können sich bei einer Datenschutzaufsichtsbehörde beschweren, etwa bei der <a href="https://www.datenschutz.sachsen.de/">Sächsischen Datenschutz- und Transparenzbeauftragten</a>. Wir treffen keine ausschließlich automatisierten Entscheidungen mit rechtlicher oder vergleichbar erheblicher Wirkung.</p>
<h2>Widerspruch</h2>
<p>Wenn wir Daten auf Grundlage berechtigter Interessen verarbeiten, können Sie aus Gründen Ihrer besonderen Situation jederzeit widersprechen (Art. 21 DSGVO). Wenden Sie sich dazu an den oben genannten Verantwortlichen.</p>`,
                en: `<h2>Controller</h2>
{{provider}}
<h2>Your boards and exports</h2>
<p>PCB Styler processes locally selected boards and ZIP archives in your browser. The app does not upload those files to the server for editing or export. Saved projects contain the original board file and your settings. You decide when to save, share or delete them.</p>
<p>The page address describes the open view so that you can save or share it as a link. It can contain the file name, component references, labels and colour settings, but not the board file. File names and labels follow the # character and are not sent to the web server when the page loads. If a link leads to a public board on GitHub, your browser downloads the file directly from there. GitHub receives connection data such as your IP address. We rely on our legitimate interest in displaying the linked board (Article 6(1)(f) GDPR). The <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">GitHub privacy statement</a> applies.</p>
<p>If you give a browser assistant access to WebMCP tools, it can read information about the open board and obtain exports. Check the assistant’s permissions and privacy notice before using confidential designs.</p>
<h2>Website and contact</h2>
<p>We and our hosting provider process connection data such as your IP address, time, requested address, status code and browser identifier to deliver this website, diagnose problems and prevent abuse. Access requires this connection. The legal basis is our legitimate interest in a secure and reliable service (Article 6(1)(f) GDPR).</p>
<p>When you contact us, we process your message and contact details to respond. Our email provider processes the data needed for this purpose. We rely on our legitimate interest in handling your request (Article 6(1)(f) GDPR) or, for contractual or pre-contractual enquiries, Article 6(1)(b) GDPR. When you follow an external link, the destination receives connection data and its own privacy notice applies.</p>
<h2>Cookies and browser storage</h2>
<p>We use local browser storage to remember your language, colour scheme and analytics choice. These preferences stay on your device until you change them or clear site data. If storage is unavailable, the analytics decision applies only to the open page. We rely on our legitimate interest in respecting your choices (Article 6(1)(f) GDPR and section 25(2)(2) of the German TDDDG).</p>
<h2>Optional analytics</h2>
<p><strong>You can use PCB Styler without analytics.</strong> Only with your consent does the app load a script from analytics.andrefiedler.de. We use this service to understand usage and diagnose errors. The script does not require analytics cookies. It uses device characteristics to recognise your browser under a pseudonymous identifier (fingerprinting).</p>
<p>These characteristics include browser, operating system, language, screen information, available fonts and signals from Canvas, WebGL and the audio interface. The analytics service also receives your IP address, page address and title, referrer, visit duration, click and mouse movement counts and technical error reports. The page address and referrer are shortened to the domain and path before they are sent. Details of the open view, such as the file name and labels, are left out. Addresses and error messages may contain personal details. Pseudonymous data is not anonymous.</p>
<p>The legal bases are <a href="https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng">Article 6(1)(a) GDPR</a> and <a href="https://www.gesetze-im-internet.de/ttdsg/__25.html">section 25(1) TDDDG</a>. You may withdraw consent at any time in <a href="/?privacy=analytics">Analytics settings</a>. This stops future transmission and does not affect the lawfulness of processing before withdrawal.</p>
<h2>Retention</h2>
<p>We retain connection data for as long as needed for delivery, troubleshooting and protection against abuse. The relevant usage evaluation or error investigation determines how long analytics data is needed. Personal data is then deleted or anonymised. We delete messages once the enquiry is resolved unless statutory retention obligations or specific legal claims require longer storage.</p>
<h2>Your rights</h2>
<p>Subject to the applicable requirements, you can request access, rectification, erasure, restriction of processing and data portability. You can complain to a data protection authority, including the <a href="https://www.datenschutz.sachsen.de/">Saxon Data Protection and Transparency Commissioner</a>. We do not make solely automated decisions with legal or similarly significant effects.</p>
<h2>Right to object</h2>
<p>You may object at any time to processing based on legitimate interests for reasons relating to your particular situation (Article 21 GDPR). To do so, contact the controller listed above.</p>`
            }
        ]
    }
}
