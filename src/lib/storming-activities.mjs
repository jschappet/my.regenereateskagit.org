// Keep the original spot key and commit ID so existing stories still open.
export const activities = [
 {
  slug:'spot', id:'storming-the-sound', label:'A favorite spot',
  title:'Tell us about your favorite spot in Skagit',
  description:'Share a place you love and what makes it special.',
  field:'Please name your place in Skagit.', placeholder:'A place in Skagit',
  prompt:'Please share a picture of one of your favorite places. Please describe what makes this space special for you.'
 },
 {
  slug:'attention', id:'storming-the-sound-attention', label:'A spot that needs attention',
  title:'Is there a spot you know of that needs attention?',
  description:'Point out a place that could use some care.',
  field:'Spot that needs attention', placeholder:'Where did you notice it?',
  prompt:'What did you notice? Describe what could help this place.'
 },
 {
  slug:'experience', id:'storming-the-sound-experience', label:'My Storming the Sound experience',
  title:'Tell us about your experience at Storming the Sound',
  description:'Share a new connection, a follow-up or something that excited you.',
  field:'Story title', placeholder:'What stayed with you?',
  prompt:'Tell us about a new connection, something you want to follow up on, or something new you’re excited about.'
 }
];

export function activityUrl(item) {
 return item ? '/spot/?activity='+item.slug : '/spot/';
}

export function workspaceKey(item, user) {
 return 'storming-the-sound:'+item.slug+':'+user;
}
