import { request } from './request.js'

// The address of a class's study groups.
function groupsPath(classId) {
  return `/api/classes/${encodeURIComponent(classId)}/study-groups`
}

// Gets a class's study groups, newest first. Each has id, name, description, max_members (null
// for no limit), created_at, member_count, is_full, is_member, teacher_made, owner_username
// and owner_display_name.
export async function getStudyGroups(classId) {
  const data = await request(groupsPath(classId))
  return data.groups
}

// Gets one study group, with `members` (id, username, display_name, joined_at) in the order they joined.
export async function getStudyGroup(classId, groupId) {
  const data = await request(`${groupsPath(classId)}/${groupId}`)
  return data.group
}

// Makes a study group. `fields` is { name, description?, max_members? }. Returns { id }.
// A student who makes a group joins it. A group the teacher makes is locked: only the teacher
// adds and removes its members.
export function createStudyGroup(classId, fields) {
  return request(groupsPath(classId), { method: 'POST', body: fields })
}

// Deletes a study group. Only its owner or the class teacher can.
export function deleteStudyGroup(classId, groupId) {
  return request(`${groupsPath(classId)}/${groupId}`, { method: 'DELETE' })
}

// Joins a study group. Students only. Fails if it's full or the teacher made it.
export function joinStudyGroup(classId, groupId) {
  return request(`${groupsPath(classId)}/${groupId}/join`, { method: 'POST' })
}

// Leaves a study group. Students only. Returns { left, group_deleted }: group_deleted is true
// when you were the last member, so the group no longer exists.
export function leaveStudyGroup(classId, groupId) {
  return request(`${groupsPath(classId)}/${groupId}/leave`, { method: 'POST' })
}

// Adds a student in the class to a study group, by username. Teacher only.
export function addStudyGroupMember(classId, groupId, username) {
  return request(`${groupsPath(classId)}/${groupId}/members`, { method: 'POST', body: { username } })
}

// Removes a student from a study group. Teacher only. Returns { removed, group_deleted }.
export function removeStudyGroupMember(classId, groupId, userId) {
  return request(`${groupsPath(classId)}/${groupId}/members/${userId}`, { method: 'DELETE' })
}
