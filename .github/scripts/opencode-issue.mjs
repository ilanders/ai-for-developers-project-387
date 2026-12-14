import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'))
const eventName = process.env.GITHUB_EVENT_NAME
const repository = process.env.GITHUB_REPOSITORY
const endpoint = `repos/${repository}`

function github(path, ...options) {
  const result = execFileSync('gh', ['api', path, ...options], { encoding: 'utf8' })
  return JSON.parse(result)
}

function githubPages(path) {
  return github(path, '--paginate', '--slurp').flat()
}

function ownerCommand() {
  if (
    !['issue_comment', 'pull_request_review_comment'].includes(eventName) ||
    event.comment.user.type !== 'User' ||
    event.comment.user.id !== event.repository.owner.id
  ) {
    return
  }
  return event.comment.body.match(/^\/(?:opencode|oc)(?: +|$)([\s\S]*)/i)?.[1].trim()
}

function route() {
  const request = ownerCommand()
  if (request === undefined) return

  const number = (event.issue ?? event.pull_request).number
  const skill = request.split(/\s/, 1)[0].replace(/^@/, '').toLowerCase()
  const realIssue = eventName === 'issue_comment' && !event.issue.pull_request
  let mode = 'read'
  switch (skill) {
    case 'to-spec':
    case 'to-tickets':
      if (!realIssue) return
      mode = 'publish'
      break
    case 'implement-spec':
      if (!realIssue) return
      if (!specNumber(request))
        throw new Error('Use /oc implement-spec #<spec> on the source issue')
      mode = 'implement'
      break
    default: {
      const head = event.issue?.pull_request
        ? github(`${endpoint}/pulls/${number}`).head
        : event.pull_request?.head
      if (head && head.repo?.full_name !== repository) return
    }
  }

  process.stdout.write(`number=${number}\nmode=${mode}\nskill=${mode === 'read' ? '' : skill}\n`)
}

function specNumber(request) {
  return request?.match(/^@?implement-spec[ \t]+#([1-9][0-9]*)$/i)?.[1]
}

const scopeEvents = new Set([
  'renamed',
  'parent_issue_added',
  'parent_issue_removed',
  'sub_issue_added',
  'sub_issue_removed',
  'blocked_by_added',
  'blocked_by_removed',
  'blocking_added',
  'blocking_removed',
])

function bodyEditedAfter(issue, approvedAt) {
  if (issue.updated_at <= approvedAt) return false

  const result = github(
    'graphql',
    '-f',
    'query=query($id: ID!) { node(id: $id) { ... on Issue { lastEditedAt } } }',
    '-f',
    `id=${issue.node_id}`,
  )
  const issueEdit = result.data.node
  if (!issueEdit) throw new Error(`Could not verify the edit history of issue #${issue.number}`)
  return issueEdit.lastEditedAt !== null && issueEdit.lastEditedAt > approvedAt
}

function approval() {
  const number = specNumber(ownerCommand())
  if (!number || eventName !== 'issue_comment' || event.issue.pull_request) {
    throw new Error('Implementation requires an owner command on the source issue')
  }

  const currentComment = github(`${endpoint}/issues/comments/${event.comment.id}`)
  if (
    currentComment.body !== event.comment.body ||
    currentComment.user.id !== event.comment.user.id
  ) {
    throw new Error('The approval comment changed. Use a new command on the source issue.')
  }

  const spec = github(`${endpoint}/issues/${number}`)
  if (
    spec.pull_request ||
    spec.parent_issue_url !== `${event.repository.url}/issues/${event.issue.number}`
  ) {
    throw new Error(`Spec #${number} must be a child of source issue #${event.issue.number}`)
  }

  const tickets = githubPages(`${endpoint}/issues/${number}/sub_issues?per_page=100`)
  if (tickets.length === 0) throw new Error(`Spec #${number} has no linked tickets`)
  if (tickets.some((ticket) => ticket.repository_url !== event.repository.url)) {
    throw new Error(`All tickets for spec #${number} must belong to ${repository}`)
  }

  const ticketPlan = tickets
    .sort((a, b) => a.number - b.number)
    .map((ticket) => ({
      ...describe(ticket),
      blockedBy: githubPages(
        `${endpoint}/issues/${ticket.number}/dependencies/blocked_by?per_page=100`,
      )
        .map((blocker) => blocker.html_url)
        .sort(),
    }))
  const approvedAt = event.comment.created_at
  for (const issue of [spec, ...tickets]) {
    const timeline = githubPages(`${endpoint}/issues/${issue.number}/timeline?per_page=100`)
    if (
      bodyEditedAfter(issue, approvedAt) ||
      timeline.some((item) => item.created_at > approvedAt && scopeEvents.has(item.event))
    ) {
      throw new Error(
        `Issue #${issue.number} changed after approval. Use a new command on the source issue.`,
      )
    }
  }

  function describe(issue) {
    return { number: issue.number, url: issue.html_url, title: issue.title, body: issue.body }
  }

  const scope = {
    source: event.issue.html_url,
    spec: describe(spec),
    tickets: ticketPlan,
    command: event.comment.html_url,
    branch: `opencode/source-${event.issue.number}-approval-${event.comment.id}`,
  }
  process.stdout.write(JSON.stringify(scope) + '\n')
}

try {
  switch (process.argv[2]) {
    case 'approval':
      approval()
      break
    case 'request':
      process.stdout.write(ownerCommand() ?? '')
      break
    case 'route':
      route()
      break
    default:
      throw new Error('Expected route, request, or approval')
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
