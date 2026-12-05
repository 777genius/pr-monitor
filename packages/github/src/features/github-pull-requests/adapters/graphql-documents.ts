import type { GitHubGraphQLOperation } from "./transport.js";

/** Fixed query documents: renderer inputs can select neither a query nor an arbitrary GraphQL operation. */
export const GRAPHQL_DOCUMENTS: Readonly<Record<GitHubGraphQLOperation, string>> = {
  "repository-board-shipping": `
    query RepositoryBoardShipping($ids: [ID!]!, $includeDeployments: Boolean!) {
      nodes(ids: $ids) {
        ... on WorkflowRun {
          id url runAttempt event createdAt
          workflow { databaseId }
          checkSuite {
            status conclusion
            repository { id nameWithOwner defaultBranchRef { name } }
            branch { name }
            commit {
              oid
              repository { id }
              history(first: 100) {
                nodes { oid repository { id } }
                pageInfo { hasNextPage }
              }
            }
            checkRuns(first: 100, filterBy: { checkType: ALL }) {
              nodes {
                id name startedAt completedAt status conclusion
                repository { id }
                deployment @include(if: $includeDeployments) {
                  id commitOid environment
                  repository { id }
                  latestStatus { state createdAt }
                  statuses(first: 20) {
                    nodes { id state environment createdAt }
                    pageInfo { hasNextPage }
                  }
                }
              }
              pageInfo { hasNextPage }
            }
          }
        }
      }
    }
  `,
  "repository-board-workflow-files": `
    query RepositoryBoardWorkflowFiles($ids: [ID!]!) {
      nodes(ids: $ids) {
        ... on WorkflowRun {
          id
          url
          runAttempt
          event
          createdAt
          workflow { databaseId }
          checkSuite { commit { oid } repository { id nameWithOwner } }
          file {
            path
            repositoryName
            repositoryFileUrl
            viewerCanReadRepository
            run { id url runAttempt }
          }
        }
      }
    }
  `,
  "repository-board-inventory": `
    query RepositoryBoardInventory(
      $owner: String!
      $name: String!
      $states: [PullRequestState!]!
      $first: Int!
      $after: String
    ) {
      repository(owner: $owner, name: $name) {
        id
        defaultBranchRef { name }
        pullRequests(
          first: $first
          after: $after
          states: $states
          orderBy: { field: UPDATED_AT, direction: DESC }
        ) {
          nodes {
            id
            number
            title
            url
            state
            isDraft
            createdAt
            updatedAt
            closedAt
            mergedAt
            headRefName
            baseRefName
            headRefOid
            baseRefOid
            headRepository { id nameWithOwner }
            author { login }
            additions
            deletions
            changedFiles
            mergeCommit { oid }
            mergeable
            mergeStateStatus
          }
          pageInfo { hasNextPage endCursor }
        }
      }
    }
  `,
  "repository-board-details": `
    query RepositoryBoardPullRequestDetails($ids: [ID!]!) {
      nodes(ids: $ids) {
        ... on PullRequest {
          id
          number
          mergeQueueEntry {
            id
            position
            state
            estimatedTimeToMerge
            enqueuedAt
            headCommit { oid repository { id } }
          }
          reviewThreads(first: 100) {
            totalCount
            pageInfo { hasNextPage endCursor }
            nodes {
              id
              isResolved
              isOutdated
              path
              line
              comments(first: 10) {
                pageInfo { hasNextPage }
                nodes {
                  id
                  author { login }
                  body
                  createdAt
                  url
                }
              }
            }
          }
          timelineItems(last: 60, itemTypes: [ADDED_TO_MERGE_QUEUE_EVENT, REMOVED_FROM_MERGE_QUEUE_EVENT, MERGED_EVENT, CLOSED_EVENT, HEAD_REF_FORCE_PUSHED_EVENT, HEAD_REF_DELETED_EVENT, READY_FOR_REVIEW_EVENT, CONVERT_TO_DRAFT_EVENT]) {
            pageInfo { hasPreviousPage startCursor }
            nodes {
              __typename
              ... on AddedToMergeQueueEvent { id createdAt actor { login } }
              ... on RemovedFromMergeQueueEvent { id createdAt actor { login } reason }
              ... on MergedEvent { id createdAt actor { login } }
              ... on ClosedEvent { id createdAt actor { login } }
              ... on HeadRefForcePushedEvent { id createdAt actor { login } beforeCommit { oid } afterCommit { oid } }
              ... on HeadRefDeletedEvent { id createdAt actor { login } headRefName }
              ... on ReadyForReviewEvent { id createdAt actor { login } }
              ... on ConvertToDraftEvent { id createdAt actor { login } }
            }
          }
        }
      }
    }
  `,
  "repository-board-continuation": `
    query RepositoryBoardContinuation(
      $id: ID!
      $reviewAfter: String
      $timelineBefore: String
      $includeReview: Boolean!
      $includeTimeline: Boolean!
    ) {
      node(id: $id) {
        ... on PullRequest {
          reviewThreads(first: 100, after: $reviewAfter) @include(if: $includeReview) {
            totalCount
            pageInfo { hasNextPage endCursor }
            nodes {
              id
              isResolved
              isOutdated
              path
              line
              comments(first: 10) {
                pageInfo { hasNextPage endCursor }
                nodes {
                  id
                  author { login }
                  body
                  createdAt
                  url
                }
              }
            }
          }
          timelineItems(
            last: 60
            before: $timelineBefore
            itemTypes: [ADDED_TO_MERGE_QUEUE_EVENT, REMOVED_FROM_MERGE_QUEUE_EVENT, MERGED_EVENT, CLOSED_EVENT, HEAD_REF_FORCE_PUSHED_EVENT, HEAD_REF_DELETED_EVENT, READY_FOR_REVIEW_EVENT, CONVERT_TO_DRAFT_EVENT]
          ) @include(if: $includeTimeline) {
            pageInfo { hasPreviousPage startCursor }
            nodes {
              __typename
              ... on AddedToMergeQueueEvent { id createdAt actor { login } }
              ... on RemovedFromMergeQueueEvent { id createdAt actor { login } reason }
              ... on MergedEvent { id createdAt actor { login } }
              ... on ClosedEvent { id createdAt actor { login } }
              ... on HeadRefForcePushedEvent { id createdAt actor { login } beforeCommit { oid } afterCommit { oid } }
              ... on HeadRefDeletedEvent { id createdAt actor { login } headRefName }
              ... on ReadyForReviewEvent { id createdAt actor { login } }
              ... on ConvertToDraftEvent { id createdAt actor { login } }
            }
          }
        }
      }
    }
  `,
};
