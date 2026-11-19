/**
 * Test page for 「ひな形からサイトを作る」: the real wizard with the REST API answered by a
 * small in-page server that follows SiteBuilder.php (missing materials, idempotent build per
 * request id, cancel of unedited drafts, apply). The server state is kept in sessionStorage,
 * so a reload keeps it like a real site would. window.failNext = 'build' makes the server
 * create the pages but lose the response (a dropped connection).
 */
import apiFetch from '@wordpress/api-fetch';

const template = {
	id: 'small-shop',
	title: '小さなお店・事業紹介',
	description: 'テスト用',
	scopes: {
		top: 'トップ1ページだけ作る',
		full: 'トップ＋店舗案内＋お問い合わせを作る',
	},
	materials: [
		{ key: 'shopName', label: '店名', required: true },
		{ key: 'tagline', label: 'キャッチコピー（大見出し）', required: true },
		{
			key: 'intro',
			label: '紹介文（1〜2文）',
			required: true,
			multiline: true,
		},
		{ key: 'image', label: 'お店の写真', type: 'image' },
		{
			key: 'reserveUrl',
			label: '予約ページのURL（予約サービスなど）',
			type: 'url',
		},
		{ key: 'phone', label: '電話番号' },
		{ key: 'email', label: 'メールアドレス', type: 'email' },
		{ key: 'address', label: '住所' },
		{ key: 'hours', label: '営業時間・定休日' },
		{ key: 'feature1', label: 'こだわり1（見出し｜説明）' },
		{ key: 'feature2', label: 'こだわり2（見出し｜説明）' },
		{ key: 'feature3', label: 'こだわり3（見出し｜説明）' },
	],
	sections: {
		hero: {
			label: 'ヒーロー',
			required: true,
			why: '理由',
			lesson: 'action',
		},
		features: {
			label: 'こだわり',
			required: false,
			why: '理由',
			lesson: 'group',
		},
		info: {
			label: '店舗情報',
			required: false,
			why: '理由',
			lesson: 'order',
		},
		reserve: {
			label: '予約の帯',
			required: true,
			why: '理由',
			lesson: 'device',
		},
	},
	pages: {
		home: { title: 'トップ', slug: 'home', scope: 'top' },
		about: { title: '店舗案内', slug: 'about', scope: 'full' },
		contact: {
			title: 'ご予約・お問い合わせ',
			slug: 'contact',
			scope: 'full',
		},
	},
};

type Db = {
	next: number;
	pages: Record< string, Record< string, any > >;
	calls: string[];
};
const KEY = 'neco-sb-harness-db';
const db = (): Db =>
	JSON.parse( window.sessionStorage.getItem( KEY ) || 'null' ) || {
		next: 100,
		pages: {},
		calls: [],
	};
const store = ( value: Db ) =>
	window.sessionStorage.setItem( KEY, JSON.stringify( value ) );

function missing( m: any, sections: string[] ) {
	const out = template.materials
		.filter( ( f: any ) => f.required && ! m[ f.key ] )
		.map( ( f: any ) => ( { key: f.key, label: f.label } ) );
	if ( ! m.reserveUrl && ! m.phone && ! m.email ) {
		out.push( {
			key: 'reserveUrl',
			label: '予約URL、電話番号、メールアドレスのいずれか',
		} );
	}
	if ( sections.includes( 'features' ) ) {
		for ( const key of [ 'feature1', 'feature2', 'feature3' ] ) {
			if ( ! m[ key ] ) {
				out.push( { key, label: key } );
			}
		}
	}
	return out;
}
const roles = ( scope: string ) =>
	scope === 'full' ? [ 'contact', 'about', 'home' ] : [ 'home' ];
const describe = ( role: string, page: any, resumed = false ) => ( {
	role,
	id: page.id,
	title: page.title,
	status: page.status,
	edit: `#edit-${ page.id }`,
	preview: `#preview-${ page.id }`,
	resumed,
	edited: Boolean( page.edited ),
} );

( window as any ).sbDb = db;
( window as any ).sbEdit = ( id: number ) => {
	const d = db();
	for ( const pages of Object.values( d.pages ) ) {
		for ( const page of Object.values( pages ) as any[] ) {
			if ( page.id === id ) {
				page.edited = true;
			}
		}
	}
	store( d );
};
apiFetch.setFetchHandler( async ( options: any ) => {
	const path = String( options.path || '' ).split( '?' )[ 0 ];
	const body = options.data || {};
	const d = db();
	d.calls.push( path );
	store( d );
	if ( path === '/neco/v1/site-builder' ) {
		return {
			templates: [ template ],
			home: null,
			requests: [],
			can: { publish: true, site: true, nav: true },
		};
	}
	const op = path.split( '/' ).pop();
	const m = body.materials || {};
	const sections = Array.isArray( body.sections ) ? body.sections : [];
	if ( op === 'plan' ) {
		return {
			missing: missing( m, sections ),
			sections,
			pages: roles( body.scope ).map( ( role ) => ( {
				role,
				title:
					role === 'home'
						? m.shopName || 'トップ'
						: ( template.pages as any )[ role ].title,
				status: 'draft',
			} ) ),
			nav:
				body.scope === 'full'
					? [ '店舗案内', 'ご予約・お問い合わせ' ]
					: [],
			reserve:
				m.reserveUrl || ( m.phone ? `tel:${ m.phone }` : '#reserve' ),
			home: { current: null, note: '適用の画面で選べます。' },
		};
	}
	if ( op === 'build' ) {
		const lack = missing( m, sections );
		if ( lack.length ) {
			throw {
				code: 'neco_builder_missing',
				message: '必須の素材が入っていません',
			};
		}
		const before = { ...( d.pages[ body.request ] || {} ) };
		const pages = ( d.pages[ body.request ] ||= {} );
		for ( const role of roles( body.scope ) ) {
			if ( ! pages[ role ] ) {
				d.next += 1;
				pages[ role ] = {
					id: d.next,
					title:
						role === 'home'
							? m.shopName
							: ( template.pages as any )[ role ].title,
					status: 'draft',
				};
			}
		}
		store( d );
		if ( ( window as any ).failNext === 'build' ) {
			( window as any ).failNext = '';
			throw { code: 'fetch_error', message: '通信できませんでした。' };
		}
		return {
			request: body.request,
			pages: roles( body.scope )
				.filter( ( role ) => role !== 'contact' || pages.contact )
				.map( ( role ) =>
					describe( role, pages[ role ], Boolean( before[ role ] ) )
				),
		};
	}
	if ( op === 'cancel' ) {
		const pages = d.pages[ body.request ] || {};
		const removed: string[] = [];
		const kept: any[] = [];
		for ( const [ role, page ] of Object.entries( pages ) as any[] ) {
			if ( page.status === 'draft' && ! page.edited ) {
				removed.push( role );
				delete pages[ role ];
			} else {
				kept.push( describe( role, page ) );
			}
		}
		store( d );
		return { removed, kept };
	}
	if ( op === 'apply' ) {
		const pages = d.pages[ body.request ] || {};
		if ( body.publish ) {
			for ( const page of Object.values( pages ) as any[] ) {
				page.status = 'publish';
			}
		}
		store( d );
		return {
			done: [ body.publish && 'publish', body.nav && 'nav' ].filter(
				Boolean
			),
			pages: Object.entries( pages ).map( ( [ role, page ] ) =>
				describe( role, page )
			),
			nav: body.nav ? { id: 900, edit: '#nav' } : null,
			home: '',
		};
	}
	throw { code: 'rest_no_route', message: path };
} );
( window as any ).wp = { media: undefined };
require( '../../../packages/site-builder/src/index.tsx' );
