<?php
/** M3 acceptance: ad failures/revisions, spam outages/restoration and public data. @package WPNeco */
namespace WPNeco\Core\Http {
 function gethostbynamel( $host ) { return array( '93.184.216.34' ); }
 function dns_get_record( $host, $type ) { return array(); }
}
namespace {
use WPNeco\Modules\Ads\Ads;
use WPNeco\Modules\Ads\AutoInsert;
use WPNeco\Modules\AntiSpam\Guard;
use WPNeco\Modules\Blocks\PostData;

$pass = 0; $fail = 0; $ids = array(); $comments = array(); $users = array();
$check = static function ( string $label, bool $value ) use ( &$pass, &$fail ): void { if ( $value ) { ++$pass; } else { ++$fail; echo "  FAIL  {$label}\n"; } };
$p = WPNeco\Plugin::instance(); $modules = get_option( 'neco_modules' );
$admin = (int) get_users( array( 'role' => 'administrator', 'fields' => 'ID', 'number' => 1 ) )[0]; wp_set_current_user( $admin );
foreach ( array( 'ads', 'anti-spam', 'assist' ) as $id ) $p->modules()->set_enabled( $id, true, $p );
$p->modules()->load_enabled( $p );
if ( ! post_type_exists( Ads::POST_TYPE ) ) Ads::register();
$saved = array(); foreach ( array( Guard::OPTION, AutoInsert::OPTION, 'comment_moderation', 'comment_previously_approved' ) as $key ) $saved[$key] = get_option( $key, null );
$secret = $p->secrets()->get( 'antispam.turnstile' );
$mode = 'ok'; $captured = array();
$transport = static function ( $pre, $args, $url ) use ( &$mode, &$captured ) {
 $captured = array( 'url' => $url, 'body' => $args['body'] ?? array() );
 if ( $url !== Guard::SITEVERIFY ) return new WP_Error( 'test_no_network', 'No outbound calls in this test.' );
 if ( $mode === 'timeout' ) return new WP_Error( 'http_request_failed', 'Fixture timeout' );
 $data = array( 'success' => true, 'hostname' => wp_parse_url( home_url(), PHP_URL_HOST ), 'action' => 'comment' );
 if ( $mode === 'host' ) $data['hostname'] = 'other.invalid';
 if ( $mode === 'action' ) $data['action'] = 'login';
 return array( 'response' => array( 'code' => $mode === '503' ? 503 : 200 ), 'headers' => array(), 'cookies' => array(), 'body' => $mode === 'invalid-json' ? '{broken' : wp_json_encode($data) );
};
add_filter( 'pre_http_request', $transport, PHP_INT_MIN, 3 );
$no_mail=static fn()=>true;add_filter('pre_wp_mail',$no_mail);
$server_before = $_SERVER; $post_before = $_POST;
try {
 $a = array( 'name' => 'M3 ad fixture', 'enabled' => true, 'type' => 'html', 'code' => '<b>Revision A</b>', 'label' => 'ad' );
 $ad = Ads::save( 0, $a ); $ids[] = $ad;
 $check( 'named ad renders', str_contains( Ads::markup($ad), '<b>Revision A</b>' ) );
 $revision = wp_save_post_revision( $ad );
 $a['code'] = '<b>Revision B</b>'; Ads::save( $ad, $a );
 $check( 'ad update is visible immediately', str_contains( Ads::markup($ad), 'Revision B' ) );
 if ( ! $revision ) { $revisions = array_values( wp_get_post_revisions($ad) ); $revision = end($revisions)->ID ?? 0; }
 $check( 'ad revisions restore the registered code', $revision && wp_restore_post_revision($revision) && str_contains( Ads::markup($ad), 'Revision A' ) );
 $bad = $a; $bad['type'] = 'adsense'; $bad['client'] = 'invalid';
 $check( 'invalid AdSense settings fail without replacing the ad', is_wp_error( Ads::save($ad,$bad) ) && str_contains( Ads::markup($ad), 'Revision A' ) );
 $a['enabled'] = false; Ads::save($ad,$a); $check( 'disabled ad outputs nothing', Ads::markup($ad) === '' );
 $a['enabled'] = true; Ads::save($ad,$a); $check( 're-enabled ad returns', str_contains( Ads::markup($ad), 'Revision B' ) );
 $preview_before=$GLOBALS['wp_query']->is_preview;$GLOBALS['wp_query']->is_preview=true;
 $check('ad preview never executes registered code',!str_contains(Ads::markup($ad),'Revision B'));$GLOBALS['wp_query']->is_preview=$preview_before;
 $editor = wp_insert_user( array('user_login'=>'m3_editor_'.wp_generate_password(8,false),'user_pass'=>wp_generate_password(24),'role'=>'editor') ); $users[]=$editor;
 wp_set_current_user($editor); $check('editor can place ads',current_user_can('neco_place_ads')); $check('editor cannot register ad code',!current_user_can('neco_manage_ads'));
 $user = new WP_User($editor); $user->add_cap('neco_manage_ads'); $user->add_cap('unfiltered_html',false); wp_set_current_user(0);wp_set_current_user($editor);
 $check('ad edit/revision capabilities also require unfiltered_html',!current_user_can('edit_post',$ad));
 wp_set_current_user($admin);
 $blocks = parse_blocks('<!-- wp:paragraph --><p>A</p><!-- /wp:paragraph --><!-- wp:heading --><h2>First</h2><!-- /wp:heading --><!-- wp:paragraph --><p>B</p><!-- /wp:paragraph --><!-- wp:paragraph --><p>C</p><!-- /wp:paragraph --><!-- wp:heading --><h2>Second</h2><!-- /wp:heading -->');
 $rules=AutoInsert::rules();$rules['position']='each-h2';$rules['gap']=2;$rules['max']=1;
 $check('auto insertion honors maximum',count(AutoInsert::spots($blocks,$rules))===1);
 $rules['max']=3;$rules['gap']=3;$check('auto insertion honors paragraph spacing',count(AutoInsert::spots($blocks,$rules))===1);
 $rules['gap']=0;$check('auto insertion can target each h2',count(AutoInsert::spots($blocks,$rules))===2);
 $rules['position']='nth-h2';$rules['nth']=2;$rules['gap']=0;$rules['max']=10;
 $four=array_merge($blocks,$blocks);
 $check('nth heading means only the specified heading',count(AutoInsert::spots($four,$rules))===1);
 $rules['position']='end';$check('auto insertion supports end position',isset(AutoInsert::spots($blocks,$rules)[count($blocks)]));
 $auto_post=wp_insert_post(array('post_type'=>'post','post_status'=>'publish','post_title'=>'M3 auto insertion fixture','post_content'=>serialize_blocks($blocks)));$ids[]=$auto_post;
 $original_query=$GLOBALS['wp_query'];$original_main=$GLOBALS['wp_the_query'];$original_post=$GLOBALS['post']??null;
 $query=new WP_Query();$query->is_singular=true;$query->in_the_loop=true;$GLOBALS['wp_query']=$query;$GLOBALS['wp_the_query']=$query;$GLOBALS['post']=get_post($auto_post);
 $rule=array('enabled'=>true,'ads'=>array($ad),'postTypes'=>array('post'),'position'=>'each-h2','max'=>1,'gap'=>0,'skipManual'=>true);update_option(AutoInsert::OPTION,$rule);$raw=serialize_blocks($blocks);
 $auto=AutoInsert::filter($raw);$check('automatic ads are virtually inserted into the main article',substr_count($auto,'wp:neco/ad-slot')===1);
 $check('automatic insertion never rewrites saved content',get_post_field('post_content',$auto_post)===$raw);
 $manual='<!-- wp:neco/ad-slot {"adId":'.$ad.'} /-->'.$raw;$check('manual placement excludes automatic duplication',AutoInsert::filter($manual)===$manual);
 $rule['exclude']=array($auto_post);update_option(AutoInsert::OPTION,$rule);$check('excluded posts receive no automatic ads',AutoInsert::filter($raw)===$raw);unset($rule['exclude']);
 $rule['postTypes']=array('page');update_option(AutoInsert::OPTION,$rule);$check('automatic ads honor post types',AutoInsert::filter($raw)===$raw);$rule['postTypes']=array('post');
 $rule['excludeCategories']=wp_get_post_categories($auto_post);update_option(AutoInsert::OPTION,$rule);$check('automatic ads honor excluded categories',AutoInsert::filter($raw)===$raw);unset($rule['excludeCategories']);
 $rule['tags']=array(999999);update_option(AutoInsert::OPTION,$rule);$check('automatic ads honor required tags',AutoInsert::filter($raw)===$raw);
 $GLOBALS['wp_query']=$original_query;$GLOBALS['wp_the_query']=$original_main;$GLOBALS['post']=$original_post;
 Ads::delete($ad);$check('deleted ad outputs nothing',Ads::markup($ad)==='');

 update_option(Guard::OPTION,array('guestLimit'=>2,'userLimit'=>3,'window'=>3600,'minSeconds'=>0,'words'=>'forbidden-one,forbidden-two','hold'=>3,'spam'=>6));
 $_SERVER['REMOTE_ADDR']='2001:db8::'.bin2hex(random_bytes(2)).':'.bin2hex(random_bytes(2));$_SERVER['HTTP_X_FORWARDED_FOR']='198.51.100.22';
 $check('untrusted forwarded address is ignored',Guard::client_ip(array())===$_SERVER['REMOTE_ADDR']);
 $check('trusted proxy resolves client address',Guard::client_ip(array($_SERVER['REMOTE_ADDR']))==='198.51.100.22');
 wp_set_current_user(0);
 $check('guest first submission accepted',Guard::take());$check('guest second submission accepted',Guard::take());$check('guest excess submission rejected',!Guard::take());
 wp_set_current_user($editor);$check('logged-in quota is separate from guest',Guard::take());Guard::take();Guard::take();$check('logged-in excess submission rejected',!Guard::take());
 wp_set_current_user($admin);
 $page=wp_insert_post(array('post_type'=>'post','post_status'=>'publish','post_title'=>'M3 spam fixture','comment_status'=>'open'));$ids[]=$page;
 update_post_meta($page,'_private','hidden');update_post_meta($page,'public_test','visible');
 $check('dynamic data excludes protected meta',PostData::value($page,'meta','_private')==='');
 $check('dynamic data reads a public scalar meta value',PostData::value($page,'meta','public_test')==='visible');
 $table=serialize_block(array('blockName'=>'neco/table','attrs'=>array('necoId'=>'m3chart01','data'=>array('cells'=>array(array(array('text'=>'Month'),array('text'=>'Value')),array(array('text'=>'April'),array('text'=>'120')),array(array('text'=>'May'),array('text'=>'90'))))),'innerBlocks'=>array(),'innerHTML'=>'','innerContent'=>array()));
 $rows=WPNeco\Modules\Blocks\Chart::table_rows($table,'m3chart01','A1:B3');
 $check('chart reads its referenced table range',$rows===array(array('Month','Value'),array('April','120'),array('May','90')));
 $check('chart range selects a single cell',WPNeco\Modules\Blocks\Chart::table_rows($table,'m3chart01','B2:B2')===array(array('120')));
 $changed=str_replace('120','240',$table);$new_rows=WPNeco\Modules\Blocks\Chart::table_rows($changed,'m3chart01','A1:B3');
 $check('chart sees table content updates',$new_rows[1][1]==='240');
 $settings=Guard::settings();$settings['guestLimit']=100;$settings['userLimit']=500;$settings['words']='forbidden-one,forbidden-two';$settings['proxies']='';$settings['turnstile']=true;$settings['siteKey']='audit-placeholder';update_option(Guard::OPTION,$settings);$p->secrets()->put('antispam.turnstile','audit-placeholder');
 $verify=new ReflectionMethod(Guard::class,'siteverify');$verify->setAccessible(true);
 foreach(array('ok'=>true,'host'=>false,'action'=>false,'timeout'=>null,'503'=>null,'invalid-json'=>null) as $kind=>$expected){$mode=(string)$kind;$check('Turnstile result: '.$kind,$verify->invoke(null,'fixture-token')===$expected);}
 $check('Turnstile does not send the visitor IP',!array_key_exists('remoteip',$captured['body']));
 $mode='timeout';$_POST=array('cf-turnstile-response'=>'fixture-token');Guard::form_gate();
 $data=array('comment_post_ID'=>$page,'comment_author'=>'Visitor','comment_author_email'=>'visitor@example.test','comment_author_url'=>'','comment_content'=>'A legitimate linked comment https://example.test/'.wp_generate_password(8,false),'user_id'=>0);
 update_option('comment_moderation',0);update_option('comment_previously_approved',0);
 $comment=wp_new_comment($data,true);if(!is_wp_error($comment))$comments[]=$comment;
 $check('Turnstile outage saves for moderation',!is_wp_error($comment)&&get_comment($comment)->comment_approved==='0');
 $meta=is_wp_error($comment)?array():get_comment_meta($comment,Guard::META,true);
 $check('outage reason is saved without tokens or text',in_array('turnstile-unavailable',$meta['reasons']??array(),true)&&!str_contains(wp_json_encode($meta),'fixture-token'));
 if(!is_wp_error($comment)){wp_set_comment_status($comment,'approve');$check('moderator can approve an outage-held comment',get_comment($comment)->comment_approved==='1');}
 $_POST=array('neco_hp'=>'bot');Guard::score(array('comment_content'=>'forbidden-one forbidden-two'));
 $check('multiple signals quarantine spam',Guard::decide(1,array())==='spam');
 $_POST=array();Guard::score(array('comment_content'=>'A fresh legitimate comment '.wp_generate_password(8,false)));
 $check('a rejected prior comment cannot contaminate the next score',Guard::decide(1,array())===1);
 $check('core moderation is never relaxed',in_array(Guard::decide(0,array()),array(0,'spam'),true));
 $check('existing spam is never approved by the guard',Guard::decide('spam',array())==='spam');
 $restore=wp_insert_comment(array_merge($data,array('comment_content'=>'False positive fixture','comment_approved'=>'spam')));$comments[]=$restore;update_comment_meta($restore,Guard::META,array('score'=>6,'reasons'=>array('words')));
 wp_set_comment_status($restore,'approve');$check('spam false positive restores through WordPress',get_comment($restore)->comment_approved==='1');
 if(!defined('REST_REQUEST'))define('REST_REQUEST',true);
 $rest_settings=get_option(Guard::OPTION);$rest_settings['userLimit']=1;$rest_settings['guestLimit']=1;update_option(Guard::OPTION,$rest_settings);
 $rest_user=wp_insert_user(array('user_login'=>'m3_rest_'.wp_generate_password(8,false),'user_pass'=>wp_generate_password(24),'role'=>'editor'));$users[]=$rest_user;wp_set_current_user($rest_user);
 $rest=rest_get_server();$make_request=static function(string $text)use($page): WP_REST_Request{$r=new WP_REST_Request('POST','/wp/v2/comments');$r->set_body_params(array('post'=>$page,'author_name'=>'REST visitor','author_email'=>'rest@example.test','content'=>$text));return $r;};
 $first=$rest->dispatch($make_request('REST editor first '.wp_generate_password(8,false)));$first_id=(int)($first->get_data()['id']??0);if($first_id)$comments[]=$first_id;
 $check('logged-in REST comment is accepted once',$first->get_status()===201);
 $before_count=(int)get_comments(array('post_id'=>$page,'count'=>true,'status'=>'all'));
 $second=$rest->dispatch($make_request('REST editor second '.wp_generate_password(8,false)));
 $check('logged-in REST excess returns 429',$second->get_status()===429);
 $check('rate-limited REST request creates no comment',(int)get_comments(array('post_id'=>$page,'count'=>true,'status'=>'all'))===$before_count);
 if($first_id){$edit=new WP_REST_Request('POST','/wp/v2/comments/'.$first_id);$edit->set_param('content','Edited existing REST comment');$check('updating an existing comment does not consume the creation quota',$rest->dispatch($edit)->get_status()===200);}
 wp_set_current_user(0);$_SERVER['REMOTE_ADDR']='2001:db8::'.bin2hex(random_bytes(2)).':'.bin2hex(random_bytes(2));$anonymous=static fn()=>true;add_filter('rest_allow_anonymous_comments',$anonymous);
 $guest_request=$make_request('REST guest first '.wp_generate_password(8,false));$guest_request->set_param('author_email','guest-'.strtolower(wp_generate_password(8,false)).'@example.test');$guest=$rest->dispatch($guest_request);$guest_id=(int)($guest->get_data()['id']??0);if($guest_id)$comments[]=$guest_id;
 $check('anonymous REST works when WordPress explicitly permits it',$guest->get_status()===201);if($guest->get_status()!==201)echo wp_json_encode($guest->get_data()).'\n';
 $check('anonymous REST excess returns 429',$rest->dispatch($make_request('REST guest second '.wp_generate_password(8,false)))->get_status()===429);
 remove_filter('rest_allow_anonymous_comments',$anonymous);
} finally {
 wp_set_current_user($admin);$_SERVER=$server_before;$_POST=$post_before;
 remove_filter('pre_http_request',$transport,PHP_INT_MIN);remove_filter('pre_wp_mail',$no_mail);
 foreach($comments as $id)wp_delete_comment($id,true);foreach($ids as $id)wp_delete_post($id,true);foreach($users as $id){require_once ABSPATH.'wp-admin/includes/user.php';wp_delete_user($id);}
 foreach($saved as $key=>$value){if(null===$value)delete_option($key);else update_option($key,$value);}
 if(null===$secret||''===$secret)$p->secrets()->delete('antispam.turnstile');else $p->secrets()->put('antispam.turnstile',$secret);
 if(null===$modules)delete_option('neco_modules');else update_option('neco_modules',$modules);
}
echo "WP-NECO M3 checks: {$pass} passed, {$fail} failed\n";if($fail)exit(1);
}
