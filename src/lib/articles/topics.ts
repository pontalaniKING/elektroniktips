/** Ämnesindelning för startsidan, översikten och menyn. Varje guide ska finnas i exakt ett ämne. */
export interface Topic {
	id: string;
	label: string;
	intro: string;
	icon: 'phone' | 'wifi' | 'lock' | 'shield';
	/** De första fyra visas på startsidan. */
	guides: string[];
}

export const topics: Topic[] = [
	{
		id: 'iphone',
		label: 'iPhone',
		intro: 'Batteri, lagring, laddning, Face ID och när telefonen inte startar.',
		icon: 'phone',
		guides: [
			'iphone-batteriet-tar-slut-snabbt', 'iphone-lagringen-full', 'iphone-startar-inte', 'iphone-laddar-inte',
			'face-id-fungerar-inte', 'batterihalsa-iphone', 'iphone-ar-langsam', 'iphone-blir-varm',
			'iphone-laddar-till-80-procent', 'iphone-kamera-suddig', 'iphone-hogtalare-mikrofon', 'appar-kraschar-iphone',
			'iphone-ansluter-inte-till-wifi', 'iphone-uppdatering-gar-inte', 'glomt-losenkoden-iphone',
			'sakerhetskopiera-iphone', 'radera-bilder-iphone-behall-i-icloud', 'hitta-min-iphone-ingen-plats',
			'byta-till-ny-iphone', 'rengora-iphone',
		],
	},
	{
		id: 'samsung-android',
		label: 'Samsung & Android',
		intro: 'Galaxy-telefoner, Google-kontot och vanliga fel i Android.',
		icon: 'phone',
		guides: [
			'samsung-batteriet-tar-slut-snabbt', 'batterihalsa-samsung-galaxy', 'samsung-skarmen-fungerar-inte',
			'samsung-startar-inte', 'samsung-lagringen-full', 'samsung-kameran-fungerar-inte', 'glomt-pin-kod-samsung',
			'android-telefonen-ar-langsam', 'hitta-borttappad-samsung', 'byta-till-ny-samsung',
			'google-konto-fungerar-inte-mobil', 'glomt-losenord-gmail', 'google-lagringen-full',
		],
	},
	{
		id: 'felsokning',
		label: 'Felsökning och funktioner',
		intro: 'Wifi, mobilnät, SIM-kort, Bluetooth, aviseringar och samtal.',
		icon: 'wifi',
		guides: [
			'mobilen-har-ingen-tackning', 'mobildata-fungerar-inte', 'puk-kod', 'bluetooth-fungerar-inte',
			'mobilen-far-inga-aviseringar', 'mobilen-hittar-inte-sim-kortet', 'mobilen-laddar-langsamt',
			'fukt-i-laddningsuttaget', 'hur-manga-watt-laddare-mobil', 'visa-wifi-losenord-mobil',
			'dela-internet-fran-mobilen', 'wifi-samtal', 'stanga-av-mobilsvar', 'blockera-nummer',
			'ta-skarmdump-mobil', 'spela-in-skarmen-mobil',
		],
	},
	{
		id: 'konton',
		label: 'Konton, iCloud och flytt',
		intro: 'Apple-konto, iCloud, BankID och att flytta till en ny telefon.',
		icon: 'lock',
		guides: [
			'skapa-apple-konto', 'glomt-losenordet-apple-konto', 'icloud-fullt', 'bankid-mobiler-2027',
			'ta-bort-apple-konto-fran-iphone', 'sluta-betala-icloud', 'gammal-sakerhetskopia-icloud', 'icloud-nar-nagon-dor',
			'byta-fran-android-till-iphone', 'overfora-kontakter-ny-mobil', 'flytta-bilder-mobil-till-dator',
			'flytta-esim-till-ny-telefon',
		],
	},
	{
		id: 'trygghet-kop',
		label: 'Köp, försäkring och säkerhet',
		intro: 'Begagnatköp, reklamation, hemförsäkring och stulen mobil.',
		icon: 'shield',
		guides: [
			'kopa-begagnad-iphone', 'trasig-mobilskarm-hemforsakring', 'stulen-mobil-hemforsakring', 'sparra-stulen-mobil',
			'kopa-begagnad-mobil-rattigheter', 'garanti-eller-reklamation-mobil', 'aktiveringslas-begagnad-iphone',
			'sakerhetsuppdateringar-mobil', 'powerbank-pa-flyget',
		],
	},
];

export const topicOf = (id: string) => topics.find((topic) => topic.guides.includes(id));
export const topicPath = (topic: Topic) => `/guider/#${topic.id}`;
