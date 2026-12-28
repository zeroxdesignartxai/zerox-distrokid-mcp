import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareSunoDraft } from '../src/suno-bridge.js';

const one={id:'a92a90e9-a94d-44c8-88a3-0d85663b309b',title:'The Choir Carrying On',song_url:'https://suno.com/song/a92a90e9-a94d-44c8-88a3-0d85663b309b',status:'complete',duration:278};

test('Suno metadata becomes safe draft without rights claims',()=>{
 const r=prepareSunoDraft({artistName:'The Real Zero X',clips:[one]});
 assert.equal(r.prepared,true);
 assert.equal(r.status,'draft_needs_review');
 assert.equal(r.release.releaseType,'single');
 assert.equal(r.release.tracks[0].sunoClipId,one.id);
 assert.equal(r.release.tracks[0].audioFilename,null);
 assert.equal(r.release.tracks[0].rightsReviewConfirmed,false);
 assert.equal(r.noPublishingPerformed,true);
 assert.equal(r.noDownloadPerformed,true);
 assert.equal(r.noCreditsSpent,true);
});
test('reject duplicate tracks and forged URL',()=>{
 const duplicate=prepareSunoDraft({clips:[one,one]});
 assert.equal(duplicate.prepared,false);
 assert.match(duplicate.errors.join(' '),/Duplicate/);
 const forged=prepareSunoDraft({clips:[{...one,song_url:'https://bad.example/song/'+one.id}]});
 assert.equal(forged.prepared,false);
 assert.match(forged.errors.join(' '),/mismatched Suno URL/);
});
test('reject invalid IDs and malformed payloads',()=>{
 assert.equal(prepareSunoDraft(null).prepared,false);
 assert.equal(prepareSunoDraft({clips:[]}).prepared,false);
 assert.equal(prepareSunoDraft({clips:[{id:'../../etc/passwd',title:'Bad'}]}).prepared,false);
});
test('incomplete clips produce warning rather than a publish-ready result',()=>{
 const result=prepareSunoDraft({clips:[{...one,status:'processing'}]});
 assert.equal(result.prepared,true);
 assert.ok(result.warnings.some(w=>/not marked complete/.test(w)));
 assert.equal(result.distroKidConnected,false);
});
