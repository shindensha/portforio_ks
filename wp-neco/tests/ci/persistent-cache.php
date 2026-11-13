<?php
/**
 * File-backed object cache used only by the disposable S2 acceptance site.
 * The installer supplies NECO_TEST_CACHE_DIR and core's cache API wrappers.
 *
 * @package WPNeco
 */
class Neco_Test_Persistent_Cache extends WP_Object_Cache {
	private array $local_groups = array();
	public function add_non_persistent_groups( $groups ) {
		foreach ( (array) $groups as $group ) {
			$this->local_groups[ $group ] = true;
		} }
	private function file( $key, $group ): string {
		return NECO_TEST_CACHE_DIR . '/' . hash( 'sha256', ( $GLOBALS['blog_id'] ?? 1 ) . '|' . $group . '|' . $key ); }
	public function get( $key, $group = 'default', $force = false, &$found = null ) {
		$group = $group ?: 'default';
		if ( isset( $this->local_groups[ $group ] ) ) {
			return parent::get( $key, $group, $force, $found );
		}
		$file  = $this->file( $key, $group );
		$entry = is_file( $file ) ? unserialize( (string) file_get_contents( $file ) ) : false;
		if ( is_array( $entry ) && ( ! $entry['expires'] || $entry['expires'] > time() ) ) {
			parent::set( $key, $entry['value'], $group );
			$found = true;
			return is_object( $entry['value'] ) ? clone $entry['value'] : $entry['value'];}
		$found = false;
		return false;
	}
	public function set( $key, $data, $group = 'default', $expire = 0 ) {
		$group  = $group ?: 'default';
		$result = parent::set( $key, $data, $group, $expire );
		if ( $result && ! isset( $this->local_groups[ $group ] ) ) {
			$temp = tempnam( NECO_TEST_CACHE_DIR, 'write-' );
			file_put_contents(
				$temp,
				serialize(
					array(
						'group'   => $group,
						'expires' => $expire ? time() + $expire : 0,
						'value'   => $data,
					)
				),
				LOCK_EX
			);
			chmod( $temp, 0600 );
			rename( $temp, $this->file( $key, $group ) );
		}
		return $result;
	}
	public function add( $key, $data, $group = 'default', $expire = 0 ) {
		$this->get( $key, $group, false, $found );
		return $found ? false : $this->set( $key, $data, $group, $expire ); }
	public function replace( $key, $data, $group = 'default', $expire = 0 ) {
		$this->get( $key, $group, false, $found );
		return $found ? $this->set( $key, $data, $group, $expire ) : false; }
	public function delete( $key, $group = 'default', $deprecated = false ) {
		parent::delete( $key, $group );
		$file = $this->file( $key, $group ?: 'default' );
		if ( is_file( $file ) ) {
			unlink( $file );
		}return true; }
	public function flush() {
		parent::flush();
		foreach ( glob( NECO_TEST_CACHE_DIR . '/*' )as$file ) {
			if ( is_file( $file ) ) {
				unlink( $file );
			}
		}return true; }
	public function flush_group( $group ) {
		parent::flush_group( $group );
		foreach ( glob( NECO_TEST_CACHE_DIR . '/*' )as$file ) {
			$entry = unserialize( (string) file_get_contents( $file ) );
			if ( is_array( $entry ) && ( $entry['group'] ?? '' ) === $group ) {
				unlink( $file );
			}
		}return true; }
	public function incr( $key, $offset = 1, $group = 'default' ) {
		$value = $this->get( $key, $group, false, $found );
		if ( ! $found ) {
			return false;
		}$value = max( 0, (int) $value + $offset );
		$this->set( $key, $value, $group );
		return $value; }
	public function decr( $key, $offset = 1, $group = 'default' ) {
		return $this->incr( $key, -$offset, $group ); }
}
