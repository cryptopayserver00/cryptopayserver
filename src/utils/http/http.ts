export class Http {
  static baseApiPath = '/api'

  // user
  static find_user_by_userid = this.baseApiPath + '/user/find_user_by_userid'
  static update_user_by_userid = this.baseApiPath + '/user/update_user_by_userid'
  static update_user_password_by_userid = this.baseApiPath + '/user/update_user_password_by_userid'
  static delete_user_by_userid = this.baseApiPath + '/user/delete_user_by_userid'
  static create_user = this.baseApiPath + '/user/create_user'
  static login = this.baseApiPath + '/user/login'
  static verify_2fa = this.baseApiPath + '/user/verify_2fa'
  static create_login_code = this.baseApiPath + '/user/create_login_code'
  static login_code_status = this.baseApiPath + '/user/login_code_status'
  static consume_login_code = this.baseApiPath + '/user/consume_login_code'
  static logout = this.baseApiPath + '/user/logout'
  static send_reset_email = this.baseApiPath + '/user/send_reset_email'
  static reset_password = this.baseApiPath + '/user/reset_password'
  static send_verify_email = this.baseApiPath + '/user/send_verify_email'
  static verify_email = this.baseApiPath + '/user/verify_email'

  // apikey
  static find_apikey_setting = this.baseApiPath + '/apikey/find_apikey_setting'
  static create_apikey_setting = this.baseApiPath + '/apikey/create_apikey_setting'
  static delete_apikey_setting_by_id = this.baseApiPath + '/apikey/delete_apikey_setting_by_id'

  // role
  static find_role = this.baseApiPath + '/role/find_role'
  static create_role = this.baseApiPath + '/role/create_role'
  static update_role_by_id = this.baseApiPath + '/role/update_role_by_id'
  static delete_role_by_id = this.baseApiPath + '/role/delete_role_by_id'

  // user role
  static find_user_roles = this.baseApiPath + '/userrole/find_user_role'
  static create_user_roles = this.baseApiPath + '/userrole/create_user_role'
  static update_userrole_by_id = this.baseApiPath + '/userrole/update_userrole_by_id'
  static delete_user_role_by_id = this.baseApiPath + '/userrole/delete_user_role_by_id'

  // store
  static find_store = this.baseApiPath + '/store/find_store'
  static find_store_by_id = this.baseApiPath + '/store/find_store_by_id'
  static find_public_store_by_id = this.baseApiPath + '/store/find_public_store_by_id'
  static create_store = this.baseApiPath + '/store/create_store'
  static update_store_by_id = this.baseApiPath + '/store/update_store_by_id'
  static archive_store_by_id = this.baseApiPath + '/store/archive_store_by_id'
  static delete_store_by_id = this.baseApiPath + '/store/delete_store_by_id'
  static find_store_stat = this.baseApiPath + '/store/find_store_stat'
  static find_store_dashboard = this.baseApiPath + '/store/find_store_dashboard'
  /** @deprecated Use find_store_stat */
  static fint_store_stat = this.baseApiPath + '/store/fint_store_stat'

  // address book of store
  static find_address_book = this.baseApiPath + '/store/addressbook/find_address_book'
  static find_address_book_by_id = this.baseApiPath + '/store/addressbook/find_address_book_by_id'
  static update_address_book_by_id =
    this.baseApiPath + '/store/addressbook/update_address_book_by_id'
  static create_address_book = this.baseApiPath + '/store/addressbook/create_address_book'
  static delete_address_book_by_id =
    this.baseApiPath + '/store/addressbook/delete_address_book_by_id'

  // notification setting of store
  static find_notification_setting = this.baseApiPath + '/setting/find_notification_setting'
  static update_notification_setting = this.baseApiPath + '/setting/update_notification_setting'

  // checkout setting of store
  static find_checkout_setting_by_id = this.baseApiPath + '/setting/find_checkout_setting_by_id'
  static update_checkout_setting_by_id = this.baseApiPath + '/setting/update_checkout_setting_by_id'

  // webhook setting of store
  static find_webhook_setting = this.baseApiPath + '/setting/find_webhook_setting'
  static find_webhook_setting_by_id = this.baseApiPath + '/setting/find_webhook_setting_by_id'
  static update_webhook_setting_by_id = this.baseApiPath + '/setting/update_webhook_setting_by_id'
  static create_webhook_setting = this.baseApiPath + '/setting/create_webhook_setting'
  static delete_webhook_setting_by_id = this.baseApiPath + '/setting/delete_webhook_setting_by_id'
  static test_webhook_setting = this.baseApiPath + '/setting/test_webhook_setting'
  static find_webhook_deliveries = this.baseApiPath + '/setting/find_webhook_deliveries'
  static find_webhook_delivery_by_id = this.baseApiPath + '/setting/find_webhook_delivery_by_id'
  static retry_webhook_delivery = this.baseApiPath + '/setting/retry_webhook_delivery'
  static find_operation_audit_logs = this.baseApiPath + '/setting/find_operation_audit_logs'

  // payout setting of store
  static find_payout_setting = this.baseApiPath + '/setting/find_payout_setting'
  static find_payout_setting_by_id = this.baseApiPath + '/setting/find_payout_setting_by_id'
  static update_payout_setting_by_id = this.baseApiPath + '/setting/update_payout_setting_by_id'
  static find_escrow_setting = this.baseApiPath + '/setting/find_escrow_setting'
  static update_escrow_setting = this.baseApiPath + '/setting/update_escrow_setting'
  static preview_create2_deploy = this.baseApiPath + '/setting/preview_create2_deploy'
  static confirm_create2_deploy = this.baseApiPath + '/setting/confirm_create2_deploy'
  static apply_xrp_signer_list = this.baseApiPath + '/setting/apply_xrp_signer_list'

  // email setting of store
  static find_email_setting = this.baseApiPath + '/setting/find_email_setting'
  static update_email_setting = this.baseApiPath + '/setting/update_email_setting'
  static create_email_setting = this.baseApiPath + '/setting/create_email_setting'
  static test_email_setting = this.baseApiPath + '/setting/test_email_setting'

  // email rule setting of store
  static find_email_rule_setting = this.baseApiPath + '/setting/find_email_rule_setting'
  static update_email_rule_setting = this.baseApiPath + '/setting/update_email_rule_setting'
  static create_email_rule_setting = this.baseApiPath + '/setting/create_email_rule_setting'
  static delete_email_rule_setting_by_id =
    this.baseApiPath + '/setting/delete_email_rule_setting_by_id'

  // payment setting
  static find_payment_setting_by_chain_id =
    this.baseApiPath + '/setting/find_payment_setting_by_chain_id'
  static update_payment_setting_by_id = this.baseApiPath + '/setting/update_payment_setting_by_id'

  // wallet
  static find_wallet = this.baseApiPath + '/wallet/find_wallet'
  static find_wallet_by_id = this.baseApiPath + '/wallet/find_wallet_by_id'
  static create_wallet = this.baseApiPath + '/wallet/create_wallet'
  static update_pwd_by_wallet_id = this.baseApiPath + '/wallet/update_pwd_by_wallet_id'
  static update_backup_by_wallet_id = this.baseApiPath + '/wallet/update_backup_by_wallet_id'
  static update_name_by_wallet_id = this.baseApiPath + '/wallet/update_name_by_wallet_id'
  static save_wallet = this.baseApiPath + '/wallet/save_wallet'
  static save_wallet_by_private_key = this.baseApiPath + '/wallet/save_wallet_by_private_key'
  static import_hardware_wallet = this.baseApiPath + '/wallet/import_hardware_wallet'
  static import_watch_only_wallet = this.baseApiPath + '/wallet/import_watch_only_wallet'
  static find_wallet_balance_by_network =
    this.baseApiPath + '/wallet/find_wallet_balance_by_network'
  static find_wallet_balances_summary =
    this.baseApiPath + '/wallet/find_wallet_balances_summary'
  static find_wallet_address_by_chain_and_network =
    this.baseApiPath + '/wallet/find_wallet_address_by_chain_and_network'
  static find_wallet_address_by_network =
    this.baseApiPath + '/wallet/find_wallet_address_by_network'
  static create_wallet_to_block_scan = this.baseApiPath + '/wallet/create_wallet_to_block_scan'
  static find_private_key_by_chain_and_network =
    this.baseApiPath + '/wallet/find_private_key_by_chain_and_network'
  static find_wallet_coin_enables = this.baseApiPath + '/wallet/find_wallet_coin_enables'
  static update_wallet_coin_enable_by_id =
    this.baseApiPath + '/wallet/update_wallet_coin_enable_by_id'
  static find_wallet_manage_by_network = this.baseApiPath + '/wallet/find_wallet_manage_by_network'
  static revoke_wallet_by_id = this.baseApiPath + '/wallet/revoke_wallet_by_id'
  static find_wallet_nfts = this.baseApiPath + '/wallet/find_wallet_nfts'
  static find_wallet_defi_positions = this.baseApiPath + '/wallet/find_wallet_defi_positions'
  static find_token_allowances = this.baseApiPath + '/wallet/find_token_allowances'
  static revoke_token_allowance = this.baseApiPath + '/wallet/revoke_token_allowance'

  // lightning network
  static find_lightning_network = this.baseApiPath + '/lightningnetwork/find_lightning_network'
  static test_connection = this.baseApiPath + '/lightningnetwork/test_connection'
  static create_lightning_network = this.baseApiPath + '/lightningnetwork/create_lightning_network'
  static update_lightning_network_setting_by_id =
    this.baseApiPath + '/lightningnetwork/update_lightning_network_setting_by_id'
  static delete_lightning_network_by_id =
    this.baseApiPath + '/lightningnetwork/delete_lightning_network_by_id'
  static send_lightning_network_transaction =
    this.baseApiPath + '/lightningnetwork/send_lightning_network_transaction'

  // ethereum
  static find_nonce = this.baseApiPath + '/ethereum/find_nonce'
  static find_gas_limit = this.baseApiPath + '/ethereum/find_gas_limit'
  static find_max_priority_fee = this.baseApiPath + '/ethereum/find_max_priority_fee'
  /** @deprecated Use find_max_priority_fee */
  static find_max_priorty_fee = this.baseApiPath + '/ethereum/find_max_priorty_fee'

  // tron
  static find_account_resource = this.baseApiPath + '/tron/find_account_resource'

  // xrp
  static find_token_trust_line = this.baseApiPath + '/xrp/find_token_trust_line'
  static create_token_trust_line = this.baseApiPath + '/xrp/create_token_trust_line'

  // transaction
  static find_transaction = this.baseApiPath + '/transaction/find_transaction'
  static send_transaction = this.baseApiPath + '/transaction/send_transaction'

  // invoice
  static create_invoice_from_external = this.baseApiPath + '/invoice/create_invoice_from_external'
  static create_invoice = this.baseApiPath + '/invoice/create_invoice'
  static find_invoice = this.baseApiPath + '/invoice/find_invoice'
  static find_invoice_by_id = this.baseApiPath + '/invoice/find_invoice_by_id'
  static find_invoice_by_order_id = this.baseApiPath + '/invoice/find_invoice_by_order_id'
  static release_invoice_escrow = this.baseApiPath + '/invoice/release_invoice_escrow'
  static refund_invoice_escrow = this.baseApiPath + '/invoice/refund_invoice_escrow'
  static find_escrow_reconciliation = this.baseApiPath + '/invoice/find_escrow_reconciliation'
  static find_escrow_decisions = this.baseApiPath + '/invoice/find_escrow_decisions'
  static find_escrow_receipt = this.baseApiPath + '/receipt/find_escrow_receipt'
  static find_escrow_receipt_keys = this.baseApiPath + '/receipt/find_escrow_receipt_keys'
  static create_deposit_sweep_job = this.baseApiPath + '/invoice/create_deposit_sweep_job'
  static execute_deposit_sweep_job = this.baseApiPath + '/invoice/execute_deposit_sweep_job'
  static propose_multisig_deposit_sweep =
    this.baseApiPath + '/invoice/propose_multisig_deposit_sweep'
  static sign_multisig_deposit_sweep = this.baseApiPath + '/invoice/sign_multisig_deposit_sweep'
  static broadcast_multisig_deposit_sweep =
    this.baseApiPath + '/invoice/broadcast_multisig_deposit_sweep'
  static find_multisig_deposit_sweep_proposals =
    this.baseApiPath + '/invoice/find_multisig_deposit_sweep_proposals'
  static find_invoice_by_store_id = this.baseApiPath + '/invoice/find_invoice_by_store_id'
  static update_invoice_order_status_by_order_id =
    this.baseApiPath + '/invoice/update_invoice_order_status_by_order_id'
  static find_invoice_by_source_type = this.baseApiPath + '/invoice/find_invoice_by_source_type'
  static create_invoice_event = this.baseApiPath + '/invoice/create_invoice_event'
  static find_invoice_event_by_order_id =
    this.baseApiPath + '/invoice/find_invoice_event_by_order_id'

  // notification
  static find_notification = this.baseApiPath + '/notification/find_notification'
  static create_notification = this.baseApiPath + '/notification/create_notification'
  static update_notification = this.baseApiPath + '/notification/update_notification'

  //plugin shopify
  static find_shopify_setting = this.baseApiPath + '/shopify/find_shopify_setting'
  static update_shopify_setting = this.baseApiPath + '/shopify/update_shopify_setting'
  static create_shopify_setting = this.baseApiPath + '/shopify/create_shopify_setting'
  static test_shopify_connection = this.baseApiPath + '/shopify/test_shopify_connection'
  static register_shopify_webhooks = this.baseApiPath + '/shopify/register_shopify_webhooks'
  static find_shopify_order_links = this.baseApiPath + '/shopify/find_shopify_order_links'

  // plugins: pay button / POS / crowdfund
  static find_pay_buttons = this.baseApiPath + '/paybutton/find_pay_buttons'
  static create_pay_button = this.baseApiPath + '/paybutton/create_pay_button'
  static update_pay_button = this.baseApiPath + '/paybutton/update_pay_button'
  static create_pay_button_invoice = this.baseApiPath + '/paybutton/create_pay_button_invoice'

  static find_point_of_sales = this.baseApiPath + '/pointofsale/find_point_of_sales'
  static create_point_of_sale = this.baseApiPath + '/pointofsale/create_point_of_sale'
  static update_point_of_sale = this.baseApiPath + '/pointofsale/update_point_of_sale'
  static create_point_of_sale_invoice =
    this.baseApiPath + '/pointofsale/create_point_of_sale_invoice'

  static find_crowdfunds = this.baseApiPath + '/crowdfund/find_crowdfunds'
  static create_crowdfund = this.baseApiPath + '/crowdfund/create_crowdfund'
  static update_crowdfund = this.baseApiPath + '/crowdfund/update_crowdfund'
  static create_crowdfund_invoice = this.baseApiPath + '/crowdfund/create_crowdfund_invoice'
  static find_crowdfund_public = this.baseApiPath + '/crowdfund/find_crowdfund_public'

  // payment request
  static create_payment_request = this.baseApiPath + '/paymentrequest/create_payment_request'
  static find_payment_request = this.baseApiPath + '/paymentrequest/find_payment_request'
  static find_payment_request_by_id =
    this.baseApiPath + '/paymentrequest/find_payment_request_by_id'
  static update_payment_request_by_id =
    this.baseApiPath + '/paymentrequest/update_payment_request_by_id'

  // pull payment
  static create_pull_payment = this.baseApiPath + '/pullpayment/create_pull_payment'
  static find_pull_payment = this.baseApiPath + '/pullpayment/find_pull_payment'
  static find_pull_payment_by_id = this.baseApiPath + '/pullpayment/find_pull_payment_by_id'
  static update_pull_payment_by_id = this.baseApiPath + '/pullpayment/update_pull_payment_by_id'

  // payout
  static create_payout = this.baseApiPath + '/payout/create_payout'
  static find_payout = this.baseApiPath + '/payout/find_payout'
  static find_payout_by_id = this.baseApiPath + '/payout/find_payout_by_id'
  static update_payout_by_id = this.baseApiPath + '/payout/update_payout_by_id'
  static find_payout_by_source_type = this.baseApiPath + '/payout/find_payout_by_source_type'
  static propose_multisig_payout = this.baseApiPath + '/payout/propose_multisig_payout'
  static sign_multisig_payout = this.baseApiPath + '/payout/sign_multisig_payout'
  static broadcast_multisig_payout = this.baseApiPath + '/payout/broadcast_multisig_payout'
  static find_multisig_proposals = this.baseApiPath + '/payout/find_multisig_proposals'

  // report
  static find_report = this.baseApiPath + '/report/find_report'

  // free coin
  static get_free_coin = this.baseApiPath + '/coin/get_free_coin'

  // tool
  static find_crypto_price = this.baseApiPath + '/tool/find_crypto_price'
  static find_asset_balance = this.baseApiPath + '/tool/find_asset_balance'
  static checkout_chain_address = this.baseApiPath + '/tool/checkout_chain_address'
  static checkout_chain_address_status = this.baseApiPath + '/tool/checkout_chain_address_status'
  static find_fee_rate = this.baseApiPath + '/tool/find_fee_rate'
  static find_network_info = this.baseApiPath + '/tool/find_network_info'
  static find_sweep_status = this.baseApiPath + '/tool/find_sweep_status'
  static find_solana_network_info = this.baseApiPath + '/tool/find_solana_network_info'
  static find_gas_fee = this.baseApiPath + '/tool/find_gas_fee'
  static parse_qrcode_text = this.baseApiPath + '/tool/parse_qrcode_text'
  static upload_file = this.baseApiPath + '/tool/upload_file'
  static download_file = this.baseApiPath + '/tool/download_file'

  // schedule
  static schedule_blockscan = this.baseApiPath + '/schedule/schedule_blockscan'
  static schedule_invoice_expired = this.baseApiPath + '/schedule/schedule_invoice_expired'
  static schedule_pull_payment_expired =
    this.baseApiPath + '/schedule/schedule_pull_payment_expired'
  static schedule_payment_request_expired =
    this.baseApiPath + '/schedule/schedule_payment_request_expired'

  // AI assistant
  static find_ai_setting = this.baseApiPath + '/setting/find_ai_setting'
  static update_ai_setting = this.baseApiPath + '/setting/update_ai_setting'
  static test_ai_setting = this.baseApiPath + '/setting/test_ai_setting'
  static ai_status = this.baseApiPath + '/ai/status'
  static ai_usage = this.baseApiPath + '/ai/usage'
  static ai_ask = this.baseApiPath + '/ai/ask'
  static ai_report_summary = this.baseApiPath + '/ai/report_summary'
  static ai_troubleshoot = this.baseApiPath + '/ai/troubleshoot'
  static billing_ai_plans = this.baseApiPath + '/billing/ai_plans'
  static billing_buy_ai_plan = this.baseApiPath + '/billing/buy_ai_plan'
}
