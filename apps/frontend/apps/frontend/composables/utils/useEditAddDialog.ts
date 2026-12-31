export default <Data>() => {
  const isDialogEditAddOpen = ref(false)
  const openEditAddDialog = () => {
    isDialogEditAddOpen.value = true
  }

  const editData = ref<Data>()
  const openAdd = () => {
    editData.value = undefined
    openEditAddDialog()
  }

  const openEdit = (data: Data) => {
    editData.value = data
    openEditAddDialog()
  }

  return {
    openEditAddDialog,
    openAdd,
    openEdit,
    isDialogEditAddOpen,
    editData,
  }
}
