import {readFile, writeFile, mkdir} from 'node:fs/promises';
const here = new URL('.', import.meta.url);
const token = process.env.GITHUB_TOKEN;
if (!token) { console.log('No GITHUB_TOKEN set: skipping fetch.'); process.exit(0); }
const {username} = JSON.parse(await readFile(new URL('config.json', here)));
const query = `query($login:String!,$after:String){user(login:$login){
 followers{totalCount}
 contributionsCollection{totalCommitContributions totalPullRequestContributions totalIssueContributions
  contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}
 repositories(first:100,after:$after,ownerAffiliations:OWNER,isFork:false,privacy:PUBLIC){
  totalCount pageInfo{hasNextPage endCursor}
  nodes{stargazerCount languages(first:20){edges{size node{name color}}}}}}}`;
let after = null, user, stars = 0; const langs = {};
do {
  const res = await fetch('https://api.github.com/graphql', {method:'POST',
    headers:{Authorization:`bearer ${token}`,'User-Agent':username},
    body:JSON.stringify({query, variables:{login:username, after}})});
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json));
  user = json.data.user;
  for (const r of user.repositories.nodes) {
    stars += r.stargazerCount;
    for (const {size, node} of r.languages.edges)
      (langs[node.name] ??= {name:node.name, color:node.color, size:0}).size += size;
  }
  const p = user.repositories.pageInfo; after = p.hasNextPage ? p.endCursor : null;
} while (after);
const c = user.contributionsCollection;
await mkdir(new URL('data/', here), {recursive:true});
await writeFile(new URL('data/github.json', here), JSON.stringify({
  commits:c.totalCommitContributions, prs:c.totalPullRequestContributions, issues:c.totalIssueContributions,
  stars, repos:user.repositories.totalCount, followers:user.followers.totalCount,
  total:c.contributionCalendar.totalContributions,
  days:c.contributionCalendar.weeks.flatMap(w => w.contributionDays.map(d => ({date:d.date, count:d.contributionCount}))),
  languages:Object.values(langs).sort((a,b) => b.size - a.size)
}, null, 1));
console.log('Saved profile/data/github.json');
