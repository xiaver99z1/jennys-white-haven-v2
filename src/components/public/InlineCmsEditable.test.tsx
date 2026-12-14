import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import {
  PublicEditModeProvider,
  resetPublicEditAccessCache,
} from '#/lib/public-edit-mode'
import {
  EditableCmsImageButton,
  EditableCmsText,
} from './InlineCmsEditable'

const {
  mockPatchCmsInlineField,
  mockInvalidate,
  mockUploadCompressedCmsImage,
} = vi.hoisted(() => ({
  mockPatchCmsInlineField: vi.fn(),
  mockInvalidate: vi.fn(),
  mockUploadCompressedCmsImage: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({ invalidate: mockInvalidate }),
  Link: ({ children, to, ...props }: any) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('#/server/cms-actions', () => ({
  patchCmsInlineField: mockPatchCmsInlineField,
}))

vi.mock('#/lib/cms-upload', () => ({
  uploadCompressedCmsImage: mockUploadCompressedCmsImage,
}))

vi.mock('#/server/auth-actions', () => ({
  getPublicEditAccess: vi.fn().mockResolvedValue({
    canEdit: false,
    canManageRooms: false,
    canManageReviews: false,
    allowedCmsSections: [],
  }),
}))

describe('InlineCmsEditable (WYSIWYG text & image replace poppers)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetPublicEditAccessCache()
    window.sessionStorage.clear()
    mockPatchCmsInlineField.mockResolvedValue({ success: true })
    mockInvalidate.mockResolvedValue(undefined)
  })

  it('renders plain content with zero edit chrome in Viewing Mode or when RBAC denies section', () => {
    render(
      <PublicEditModeProvider
        initialAccess={{
          canEdit: true,
          canManageRooms: false,
          canManageReviews: false,
          allowedCmsSections: ['explore'],
        }}
        initialEditMode={true}
      >
        <EditableCmsText
          target={{ kind: 'field', sectionKey: 'about', field: 'title' }}
          label="About Us Title"
          value="Our Story"
        >
          <h2>Our Story</h2>
        </EditableCmsText>
        <EditableCmsImageButton
          target={{ kind: 'image', sectionKey: 'about', imageIndex: 0 }}
          label="Replace About Us Photo"
        />
      </PublicEditModeProvider>,
    )

    expect(screen.getByText('Our Story')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Edit About Us Title' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Replace About Us Photo' }),
    ).not.toBeInTheDocument()
  })

  it('opens the Tiptap WYSIWYG popper on click and saves inline wording changes directly', async () => {
    render(
      <PublicEditModeProvider
        initialAccess={{
          canEdit: true,
          canManageRooms: false,
          canManageReviews: false,
          allowedCmsSections: ['about'],
        }}
        initialEditMode={true}
      >
        <EditableCmsText
          target={{ kind: 'field', sectionKey: 'about', field: 'body' }}
          label="About Us Story"
          value="A peaceful island retreat."
          rich
          multiline
        >
          <p>A peaceful island retreat.</p>
        </EditableCmsText>
      </PublicEditModeProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Edit About Us Story' }))

    const dialog = await screen.findByRole(
      'dialog',
      {
        name: 'Edit About Us Story',
      },
      { timeout: 10_000 },
    )
    expect(dialog).toBeInTheDocument()
    expect(
      await screen.findByRole('button', { name: 'Bold' }, { timeout: 5_000 }),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => {
      expect(mockPatchCmsInlineField).toHaveBeenCalledWith({
        data: {
          kind: 'field',
          sectionKey: 'about',
          field: 'body',
          value: '<p>A peaceful island retreat.</p>',
          isRichText: true,
        },
      })
      expect(mockInvalidate).toHaveBeenCalledTimes(1)
    })
  })

  it('opens the Upload/Replace Image popper, uploads a compressed photo, and saves it in place', async () => {
    mockUploadCompressedCmsImage.mockResolvedValueOnce(
      '/api/media/view?key=cms/new-sanctuary.webp',
    )

    render(
      <PublicEditModeProvider
        initialAccess={{
          canEdit: true,
          canManageRooms: false,
          canManageReviews: false,
          allowedCmsSections: ['story'],
        }}
        initialEditMode={true}
      >
        <EditableCmsImageButton
          target={{ kind: 'image', sectionKey: 'story', imageIndex: 0 }}
          label="Replace Sanctuary Cover Photo"
          currentImageUrl="/api/media/view?key=cms/old-sanctuary.webp"
        />
      </PublicEditModeProvider>,
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'Replace Sanctuary Cover Photo' }),
    )

    await screen.findByRole('dialog', {
      name: 'Replace image: Replace Sanctuary Cover Photo',
    })

    const fileInput = screen.getByLabelText<HTMLInputElement>(
      'Upload replacement photo for Replace Sanctuary Cover Photo',
    )
    const file = new File(['photo-bytes'], 'haven.jpg', { type: 'image/jpeg' })
    fireEvent.change(fileInput, { target: { files: [file] } })

    await waitFor(() => {
      expect(mockUploadCompressedCmsImage).toHaveBeenCalledTimes(1)
    })

    fireEvent.click(screen.getByRole('button', { name: 'Save Photo' }))

    await waitFor(() => {
      expect(mockPatchCmsInlineField).toHaveBeenCalledWith({
        data: {
          kind: 'image',
          sectionKey: 'story',
          imageIndex: 0,
          imageUrl: '/api/media/view?key=cms/new-sanctuary.webp',
        },
      })
      expect(mockInvalidate).toHaveBeenCalledTimes(1)
    })
  })
})
