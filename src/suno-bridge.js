// ZeroX Suno metadata bridge. No Suno credentials, network calls, or DistroKid submission.
const MAX_TRACKS = 40;
const clipIdRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (s) => typeof s === 'string' ? s.trim() : '';
export const sunoInputSchema = {
  type: 'object', additionalProperties: false,
  required: ['clips'],
  properties: {
    releaseTitle: {type: 'string', maxLength: 200},
    artistName: {type: 'string', maxLength: 200},
    releaseType: {type: 'string', enum: ['single','ep','album']},
    clips: {
      type: 'array', minItems: 1, maxItems: 40,
      items: {
        type: 'object', additionalProperties: false, required: ['id','title'],
        properties: {
          id: {type: 'string'},
          title: {type: 'string'},
          song_url: {type: 'string'},
          status: {type: 'string'},
          visibility: {type: 'string'},
          duration: {type: 'number'},
          model: {type: 'string'},
          style: {type: 'string'},
          generated_at: {type: 'string'}
        }
      }
    }
  }
};
export function prepareSunoDraft(input) {
  const errors = [], warnings = [], seen = new Set();
  if(!input || typeof input !== 'object' || Array.isArray(input)) return {prepared:false,errors:['Input must be an object.']};
  if(!Array.isArray(input.clips) || input.clips.length<1 || input.clips.length>MAX_TRACKS) return {prepared:false,errors:['Provide 1 to 40 Suno clips.']};
  const tracks = [];
  for(let index=0;index<input.clips.length;index++){
    const clip=input.clips[index];
    if(!clip || typeof clip!=='object' || Array.isArray(clip)){errors.push('Track '+(index+1)+' must be an object.');continue;}
    const id=str(clip.id), title=str(clip.title), expected='https://suno.com/song/'+id;
    if(!clipIdRe.test(id)){errors.push('Track '+(index+1)+' has invalid Suno clip ID.');continue;}
    if(seen.has(id)){errors.push('Duplicate clip ID '+id);continue;}
    seen.add(id);
    if(!title || title.length>200) errors.push('Track '+(index+1)+' title must be 1-200 characters.');
    if(clip.song_url !== undefined && str(clip.song_url)!==expected) errors.push('Track '+(index+1)+' has a mismatched Suno URL.');
    if(clip.status && clip.status!=='complete') warnings.push('Track '+(index+1)+' is not marked complete.');
    tracks.push({
      source:'suno',sunoClipId:id,sunoUrl:expected,title,
      durationSeconds:typeof clip.duration==='number' && Number.isFinite(clip.duration) && clip.duration>=0 && clip.duration<36000?clip.duration:null,
      model:str(clip.model)||null,style:str(clip.style)||null,
      referenceOnly:true, audioFilename:null, songwriters:null, explicit:null,
      rightsReviewConfirmed:false,downloadVerified:false
    });
  }
  const artistName=str(input.artistName),releaseTitle=str(input.releaseTitle)||tracks[0]?.title||'';
  if(artistName && artistName.length>200) errors.push('Artist name exceeds 200 characters.');
  if(releaseTitle.length>200) errors.push('Release title exceeds 200 characters.');
  const releaseType=input.releaseType || (tracks.length===1?'single':'album');
  if(!['single','ep','album'].includes(releaseType))errors.push('Invalid release type.');
  if(errors.length) return {prepared:false,errors,warnings};
  warnings.push('Suno library metadata is not evidence that a file was downloaded or distribution rights were verified.');
  return {
    prepared:true,status:'draft_needs_review',source:'suno_library_metadata',
    release:{title:releaseTitle,primaryArtist:artistName||null,releaseType,tracks},
    missingBeforeHandoff:['Verified songwriter names and credits','Explicit-content decisions','Actual downloadable masters and filenames','Artwork file and technical inspection','Commercial-use and sample rights review','User approval for DistroKid submission'],
    warnings,noDownloadPerformed:true,noPublishingPerformed:true,noCreditsSpent:true,distroKidConnected:false
  };
}
