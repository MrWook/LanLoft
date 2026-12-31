export default <Data>() => {
  const isConfirmDialogOpen = ref(false)
  const confirmDialogData = ref<Data>()
  const onDelete = (data: Data) => {
    isConfirmDialogOpen.value = true
    confirmDialogData.value = data
  }

  return {
    isConfirmDialogOpen,
    confirmDialogData,
    onDelete,
  }
}
