'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  allPages,
  api,
  dateLabel,
  type Page,
  type Parent,
  type School,
  type Student,
} from '../lib/api';
import {
  ActionButton,
  Dialog,
  Empty,
  Field,
  Form,
  Notice,
  PageHeading,
  Pager,
  ResourceState,
  useCursor,
  useResource,
} from './ui';

export function SchoolsView({ id }: { id?: string }) {
  return id ? <SchoolDetailView id={id} /> : <SchoolDirectory />;
}

function SchoolDirectory() {
  const [open, setOpen] = useState(false);
  const cursor = useCursor();
  const resource = useResource<Page<School>>(
    `/schools?limit=25${cursor.cursor ? `&cursor=${cursor.cursor}` : ''}`,
  );
  return (
    <>
      <PageHeading
        eyebrow="Platform"
        title="Schools"
        description="Manage schools and provision their first administrator."
        action={
          <ActionButton onClick={() => setOpen(true)}>
            Create school
          </ActionButton>
        }
      />
      <section className="card">
        <div className="card-heading">
          <h2>School directory</h2>
        </div>
        <ResourceState {...resource} retry={resource.reload} />
        {!resource.loading &&
          resource.data &&
          (resource.data.items.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>School</th>
                    <th>Timezone</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {resource.data.items.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <Link
                          className="table-link"
                          href={`/workspace/schools/${s.id}`}
                        >
                          {s.name}
                        </Link>
                      </td>
                      <td>{s.timezone}</td>
                      <td>{dateLabel(s.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No schools yet. Create your first school.</Empty>
          ))}
        <Pager
          hasPrevious={cursor.hasPrevious}
          nextCursor={resource.data?.nextCursor ?? null}
          next={cursor.next}
          previous={cursor.previous}
        />
      </section>
      {open && (
        <Dialog title="Create school" onClose={() => setOpen(false)}>
          <Form
            submit="Create school"
            onCancel={() => setOpen(false)}
            onSubmit={async (data) => {
              await api('/schools', {
                method: 'POST',
                body: {
                  name: data.get('name'),
                  timezone: data.get('timezone'),
                  admin: {
                    name: data.get('adminName'),
                    email: data.get('email'),
                    password: data.get('password'),
                  },
                },
              });
              setOpen(false);
              cursor.reset();
              resource.reload();
            }}
          >
            <Field label="School name">
              <input name="name" minLength={2} maxLength={120} required />
            </Field>
            <Field label="Timezone">
              <input name="timezone" defaultValue="Asia/Kolkata" required />
            </Field>
            <div className="form-divider">First administrator</div>
            <Field label="Name">
              <input name="adminName" minLength={2} required />
            </Field>
            <Field label="Email">
              <input name="email" type="email" required />
            </Field>
            <Field
              label="Temporary password"
              hint="The administrator must change it after signing in."
            >
              <input
                name="password"
                type="password"
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
                required
              />
            </Field>
          </Form>
        </Dialog>
      )}
    </>
  );
}

interface SchoolDetail extends School {
  admins: {
    id: string;
    name: string;
    email: string;
    active: boolean;
    mustChangePassword: boolean;
  }[];
}

function SchoolDetailView({ id }: { id: string }) {
  const school = useResource<SchoolDetail>(`/schools/${id}`);
  const [resetId, setResetId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  return (
    <>
      <Link className="back-link" href="/workspace/schools">
        ← Schools
      </Link>
      <ResourceState {...school} retry={school.reload} />
      {school.data && (
        <>
          <PageHeading
            eyebrow="School details"
            title={school.data.name}
            description={`Timezone · ${school.data.timezone}`}
          />
          {notice && <Notice>{notice}</Notice>}
          <section className="card">
            <div className="card-heading">
              <h2>School administrators</h2>
            </div>
            {school.data.admins.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Access</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {school.data.admins.map((admin) => (
                      <tr key={admin.id}>
                        <td>{admin.name}</td>
                        <td>{admin.email}</td>
                        <td>
                          {admin.mustChangePassword
                            ? 'Password change required'
                            : admin.active
                              ? 'Active'
                              : 'Inactive'}
                        </td>
                        <td>
                          {admin.active && (
                            <button
                              className="text-button"
                              onClick={() => setResetId(admin.id)}
                            >
                              Reset password
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty>No school administrators found.</Empty>
            )}
          </section>
        </>
      )}
      {resetId && (
        <Dialog
          title="Reset school admin password"
          onClose={() => setResetId(null)}
        >
          <Form
            submit="Reset password"
            onCancel={() => setResetId(null)}
            onSubmit={async (data) => {
              const temporaryPassword = String(data.get('temporaryPassword'));
              if (temporaryPassword !== data.get('confirm'))
                throw new Error('Temporary passwords do not match');
              await api(`/schools/${id}/admins/${resetId}/reset-password`, {
                method: 'POST',
                body: {
                  currentPassword: data.get('currentPassword'),
                  temporaryPassword,
                },
              });
              setResetId(null);
              setNotice(
                'Password reset. The administrator must change it at next sign-in.',
              );
              school.reload();
            }}
          >
            <Field label="Your platform password">
              <input
                name="currentPassword"
                type="password"
                autoComplete="current-password"
                required
              />
            </Field>
            <Field
              label="Temporary password"
              hint="Share this securely with the school administrator."
            >
              <input
                name="temporaryPassword"
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
              />
            </Field>
            <Field label="Confirm temporary password">
              <input
                name="confirm"
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
              />
            </Field>
          </Form>
        </Dialog>
      )}
    </>
  );
}

function ParentPicker({
  schoolId,
  selected = [],
}: {
  schoolId: string;
  selected?: string[];
}) {
  const [parents, setParents] = useState<Parent[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    allPages<Parent>('/parents', schoolId)
      .then((p) => {
        if (live) setParents(p);
      })
      .catch((e: unknown) => {
        if (live)
          setError(e instanceof Error ? e.message : 'Could not load parents');
      });
    return () => {
      live = false;
    };
  }, [schoolId]);
  return (
    <Field
      label="Linked parents"
      hint="Select up to two parents. Use Ctrl or Command to select multiple."
    >
      {error ? (
        <Notice error>{error}</Notice>
      ) : (
        <select
          name="parentIds"
          multiple
          defaultValue={selected}
          size={Math.min(5, Math.max(3, parents.length))}
        >
          {parents.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.email}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

export function StudentsView({ schoolId }: { schoolId: string }) {
  const [tab, setTab] = useState<'students' | 'parents'>('students');
  const [modal, setModal] = useState<'student' | 'parent' | null>(null);
  const [editing, setEditing] = useState<Student | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importResult, setImportResult] = useState<{
    created: number;
    results: { row: number; error?: string }[];
  } | null>(null);
  const cursor = useCursor();
  const query = `?limit=25${cursor.cursor ? `&cursor=${cursor.cursor}` : ''}`;
  const students = useResource<Page<Student>>(
    tab === 'students' ? `/students${query}` : null,
    schoolId,
  );
  const parents = useResource<Page<Parent>>(
    tab === 'parents' ? `/parents${query}` : null,
    schoolId,
  );
  const active = tab === 'students' ? students : parents;
  function openStudent(student: Student | null) {
    setEditing(student);
    setModal('student');
  }
  function close() {
    setModal(null);
    setEditing(null);
    students.reload();
    parents.reload();
  }
  return (
    <>
      <PageHeading
        eyebrow="School records"
        title="Students & parents"
        description="Manage student records and family links."
        action={
          <div className="button-group">
            <button
              className="button secondary"
              onClick={() => {
                setImportResult(null);
                setImportOpen(true);
              }}
            >
              Import CSV
            </button>
            <button
              className="button secondary"
              onClick={() => setModal('parent')}
            >
              Add parent
            </button>
            <ActionButton onClick={() => openStudent(null)}>
              Add student
            </ActionButton>
          </div>
        }
      />
      <section className="card">
        <div className="tabs">
          <button
            className={tab === 'students' ? 'selected' : ''}
            onClick={() => {
              setTab('students');
              cursor.reset();
            }}
          >
            Students
          </button>
          <button
            className={tab === 'parents' ? 'selected' : ''}
            onClick={() => {
              setTab('parents');
              cursor.reset();
            }}
          >
            Parents
          </button>
        </div>
        <ResourceState {...active} retry={active.reload} />
        {tab === 'students' &&
          !students.loading &&
          students.data &&
          (students.data.items.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Class</th>
                    <th>Roll number</th>
                    <th>Parents</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {students.data.items.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <strong>{s.name}</strong>
                      </td>
                      <td>{s.class}</td>
                      <td>{s.rollNumber}</td>
                      <td>{s.parentIds.length} linked</td>
                      <td>
                        <button
                          className="text-button"
                          onClick={() => openStudent(s)}
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No students yet.</Empty>
          ))}
        {tab === 'parents' &&
          !parents.loading &&
          parents.data &&
          (parents.data.items.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Parent</th>
                    <th>Email</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {parents.data.items.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <strong>{p.name}</strong>
                      </td>
                      <td>{p.email}</td>
                      <td>{dateLabel(p.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No parent accounts yet.</Empty>
          ))}
        <Pager
          hasPrevious={cursor.hasPrevious}
          nextCursor={active.data?.nextCursor ?? null}
          next={cursor.next}
          previous={cursor.previous}
        />
      </section>
      {importOpen && (
        <Dialog title="Import students" onClose={() => setImportOpen(false)}>
          {importResult ? (
            <div className="form">
              <Notice>Created {importResult.created} students.</Notice>
              {importResult.results
                .filter((row) => row.error)
                .map((row) => (
                  <p key={row.row}>
                    Row {row.row} · {row.error}
                  </p>
                ))}
              <button
                className="button secondary"
                onClick={() => setImportOpen(false)}
              >
                Done
              </button>
            </div>
          ) : (
            <Form
              submit="Import students"
              onCancel={() => setImportOpen(false)}
              onSubmit={async (data) => {
                const file = data.get('file');
                if (!(file instanceof File) || file.size > 400000)
                  throw new Error('Choose a CSV file up to 400 KB');
                const result = await api<{
                  created: number;
                  results: { row: number; error?: string }[];
                }>('/students/import', {
                  schoolId,
                  method: 'POST',
                  body: { csv: await file.text() },
                });
                setImportResult(result);
                students.reload();
              }}
            >
              <Field
                label="CSV file"
                hint="Up to 1,000 rows. Header must be name,class,rollNumber."
              >
                <input
                  type="file"
                  name="file"
                  accept=".csv,text/csv"
                  required
                />
              </Field>
            </Form>
          )}
        </Dialog>
      )}
      {modal === 'parent' && (
        <Dialog title="Add parent" onClose={close}>
          <Form
            submit="Create parent"
            onCancel={close}
            onSubmit={async (data) => {
              await api('/parents', {
                schoolId,
                method: 'POST',
                body: {
                  name: data.get('name'),
                  email: data.get('email'),
                  password: data.get('password'),
                },
              });
              close();
            }}
          >
            <Field label="Full name">
              <input name="name" minLength={2} required />
            </Field>
            <Field label="Email">
              <input name="email" type="email" required />
            </Field>
            <Field label="Temporary password">
              <input
                name="password"
                type="password"
                minLength={12}
                maxLength={128}
                required
              />
            </Field>
          </Form>
        </Dialog>
      )}
      {modal === 'student' && (
        <Dialog
          title={editing ? 'Edit student' : 'Add student'}
          onClose={close}
        >
          <Form
            submit={editing ? 'Save changes' : 'Create student'}
            onCancel={close}
            onSubmit={async (data) => {
              const fields = {
                name: data.get('name'),
                class: data.get('class'),
                rollNumber: data.get('rollNumber'),
              };
              const parentIds = data.getAll('parentIds').map(String);
              if (parentIds.length > 2)
                throw new Error('Select at most two parents');
              if (editing) {
                await api(`/students/${editing.id}`, {
                  schoolId,
                  method: 'PATCH',
                  body: fields,
                });
                await api(`/students/${editing.id}/parents`, {
                  schoolId,
                  method: 'PUT',
                  body: { parentIds },
                });
              } else
                await api('/students', {
                  schoolId,
                  method: 'POST',
                  body: { ...fields, parentIds },
                });
              close();
            }}
          >
            <Field label="Student name">
              <input
                name="name"
                defaultValue={editing?.name}
                minLength={2}
                maxLength={120}
                required
              />
            </Field>
            <Field label="Class">
              <input
                name="class"
                defaultValue={editing?.class}
                maxLength={80}
                required
              />
            </Field>
            <Field label="Roll number">
              <input
                name="rollNumber"
                defaultValue={editing?.rollNumber}
                maxLength={40}
                required
              />
            </Field>
            <ParentPicker schoolId={schoolId} selected={editing?.parentIds} />
          </Form>
        </Dialog>
      )}
    </>
  );
}
