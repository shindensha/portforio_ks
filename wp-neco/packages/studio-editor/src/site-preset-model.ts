/** Partial Global Styles updates preserve unrelated properties, including nested ones. */
export interface Variation {
 title: string;
 settings?: Record< string, any >;
 styles?: Record< string, any >;
}
export type Part = 'colors' | 'typography' | 'spacing' | 'all';

function object( value: unknown ): value is Record< string, any > {
 return !! value && typeof value === 'object' && ! Array.isArray( value );
}

function merge( current: Record< string, any >, source: Record< string, any >, part: Part ): Record< string, any > {
 const out = { ...current };
 const accepted = part === 'colors' ? [ 'color' ] : part === 'typography' ? [ 'typography' ] : [ 'spacing', 'radius', 'shadow' ];
 for ( const [ key, value ] of Object.entries( source ) ) {
  if ( [ '__proto__', 'constructor', 'prototype' ].includes( key ) ) continue;
  if ( part === 'all' || accepted.includes( key ) ) {
   out[ key ] = object( value ) ? merge( object( out[ key ] ) ? out[ key ] : {}, value, 'all' ) : value;
  } else if ( object( value ) ) {
   const nested = merge( object( out[ key ] ) ? out[ key ] : {}, value, part );
   if ( Object.keys( nested ).length ) out[ key ] = nested;
  }
 }
 return out;
}

export function partial( variation: Variation, part: Part, current: { settings?: any; styles?: any } ) {
 return {
  settings: merge( current.settings || {}, variation.settings || {}, part ),
  styles: merge( current.styles || {}, variation.styles || {}, part ),
 };
}
