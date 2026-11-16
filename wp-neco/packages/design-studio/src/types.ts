/**
 * Data of the design studio screen (GET neco/v1/studio).
 */
export interface StudioMeta {
	section: string;
	control: string;
	order: number;
	slug?: string;
	labels?: Record< string, string >;
	css?: { var?: string; selector?: string; property?: string };
}

export interface Field {
	id: string;
	label: string;
	description: string;
	type: string;
	spec: {
		units?: string[];
		min?: number;
		max?: number;
		options?: string[];
	};
	studio: StudioMeta;
	synonyms: string[];
	value: unknown;
	editable: boolean;
}

export interface Token {
	slug: string;
	name?: string;
	color?: string;
	css?: string;
	size?: string;
	value?: string;
}

export interface Draft {
	id: number;
	changes: Record< string, unknown >;
	modified: number;
	scheduled: number;
	shareExpires: number;
}

export type PageType =
	| 'front'
	| 'post'
	| 'page'
	| 'archive'
	| 'search'
	| 'notFound';

export interface StudioData {
	sections: Array< { id: string; label: string } >;
	fields: Field[];
	tokens: {
		palette: Token[];
		fonts: Token[];
		sizes: Token[];
		spacing: Token[];
		radius: Token[];
	};
	draft: Draft | null;
	pages: Record< string, Partial< Record< PageType, string > > >;
	variants: Array< {
		slug: string;
		title: string;
		palette?: Record< string, string >;
		body?: string;
		heading?: string;
		radius?: Record< string, string >;
	} >;
	logo?: string;
	elsewhere?: {
		fonts: string;
		headerStudio: { header: boolean; footer: boolean; url: string } | null;
	};
	languages: Array< { slug: string } >;
	canPublish: boolean;
}
